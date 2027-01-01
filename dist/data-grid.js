/*** Data Grid Web Component * https://github.com/lekoala/data-grid ***/
// src/utils/formatValue.js
var formatDefaults = {
  boolean: {
    align: "center",
    minWidth: 48,
    width: 56,
    filter: "boolean"
  },
  date: {
    minWidth: 104,
    width: 120,
    filter: "date"
  },
  datetime: {
    minWidth: 152,
    width: 168
  },
  number: {
    align: "end",
    filter: "number"
  }
};
var ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
var ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/i;
var DATE_FORBIDDEN_OPTIONS = [
  "timeStyle",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "dayPeriod",
  "timeZone"
];
var DATETIME_COMPONENT_KEYS = [
  "weekday",
  "era",
  "year",
  "month",
  "day",
  "dayPeriod",
  "hour",
  "minute",
  "second",
  "fractionalSecondDigits",
  "timeZoneName"
];
function resolveLocale(grid) {
  return grid?.closest("[lang]")?.getAttribute("lang") || grid?.ownerDocument?.documentElement.lang || undefined;
}
function toLocalISODate(date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}
function normalizeBoolean(value) {
  if (value === true || value === "true" || value === 1 || value === "1") {
    return true;
  }
  if (value === false || value === "false" || value === 0 || value === "0") {
    return false;
  }
  return null;
}
function formatBoolean(value, ctx) {
  const bool = normalizeBoolean(value);
  if (bool === null) {
    return "";
  }
  const grid = ctx.grid;
  const labels = grid?.labels;
  const doc = grid?.ownerDocument ?? document;
  const span = doc.createElement("span");
  span.className = "dg-boolean";
  span.dataset.value = bool ? "true" : "false";
  span.setAttribute("role", "img");
  span.setAttribute("aria-label", bool ? labels?.booleanTrue ?? "Yes" : labels?.booleanFalse ?? "No");
  return span;
}
function resolveDateTimeOptions(format, formatOptions = {}) {
  const { style, ...options } = formatOptions;
  if (format === "date") {
    for (const key of DATE_FORBIDDEN_OPTIONS) {
      if (options[key] !== undefined) {
        throw new TypeError(`The "${format}" formatter does not accept time or timeZone options`);
      }
    }
  }
  const hasGranular = DATETIME_COMPONENT_KEYS.some((key) => options[key] !== undefined);
  if (!hasGranular) {
    if (options.dateStyle === undefined) {
      options.dateStyle = style ?? "short";
    }
    if (format === "datetime" && options.timeStyle === undefined) {
      options.timeStyle = style ?? "short";
    }
  }
  return options;
}
function parseDateValue(value, format) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      return null;
    }
    return {
      date: value,
      datetimeAttr: format === "datetime" ? value.toISOString() : toLocalISODate(value)
    };
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    return {
      date,
      datetimeAttr: format === "datetime" ? date.toISOString() : toLocalISODate(date)
    };
  }
  if (typeof value === "string") {
    if (format === "date") {
      if (!ISO_DATE.test(value)) {
        return null;
      }
      const [year, month, day] = value.split("-").map(Number);
      const date = new Date(year, month - 1, day);
      if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        return null;
      }
      return { date, datetimeAttr: value };
    }
    if (!ISO_DATETIME.test(value)) {
      return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    return { date, datetimeAttr: date.toISOString() };
  }
  return null;
}
function formatDate(value, format, formatOptions, ctx = {}) {
  const parsed = parseDateValue(value, format);
  if (!parsed) {
    return "";
  }
  const options = resolveDateTimeOptions(format, formatOptions);
  const doc = ctx.grid?.ownerDocument ?? document;
  const time = doc.createElement("time");
  time.dateTime = parsed.datetimeAttr;
  time.textContent = new Intl.DateTimeFormat(resolveLocale(ctx.grid), options).format(parsed.date);
  return time;
}
function formatNumber(value, formatOptions = {}, ctx = {}) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string" && value.trim() === "") {
    return "";
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "";
  }
  const options = { ...formatOptions };
  if (!options.style && options.currency && options.unit) {
    throw new TypeError("currency and unit cannot both infer number style");
  }
  if (options.style === undefined && options.currency) {
    options.style = "currency";
  }
  if (options.style === undefined && options.unit) {
    options.style = "unit";
  }
  return new Intl.NumberFormat(resolveLocale(ctx.grid), options).format(number);
}
function getFormatDefaults(format, formatOptions) {
  if (format === null || format === undefined) {
    return null;
  }
  if (format === "number" && formatOptions?.style === "percent") {
    return { align: "end", minWidth: 72, width: 88, filter: "number" };
  }
  return formatDefaults[format] || null;
}
function formatValue(value, format, formatOptions, ctx = {}) {
  switch (format) {
    case "boolean":
      return formatBoolean(value, ctx);
    case "date":
    case "datetime":
      return formatDate(value, format, formatOptions, ctx);
    case "number":
      return formatNumber(value, formatOptions, ctx);
    default:
      return value;
  }
}

// src/columns.js
function orderColumns(columns) {
  const start = [];
  const middle = [];
  const end = [];
  for (const column of columns) {
    if (column.position === "start") {
      start.push(column);
    } else if (column.position === "end") {
      end.push(column);
    } else {
      middle.push(column);
    }
  }
  return [...start.reverse(), ...middle, ...end];
}
function sanitizeRowAttribute(attr) {
  if (typeof attr !== "string") {
    return "";
  }
  const name = attr.trim();
  if (name.toLowerCase().startsWith("on")) {
    return "";
  }
  return name;
}
function isColumnHidden(column) {
  return Boolean(column.hidden || column.responsiveHidden);
}
function isColumnFolded(column) {
  return Boolean(column.responsiveHidden && !column.hidden);
}
function getColumnAlign(column) {
  return column.align ?? getFormatDefaults(column.format, column.formatOptions)?.align ?? null;
}
function getFirstFilterOption(column, defaultColumn) {
  const option = column.firstFilterOption || defaultColumn.firstFilterOption || { value: "", text: "" };
  return { value: "", text: option.text ?? "" };
}
function getColumnFilterType(column) {
  return column.filterType ?? getFormatDefaults(column.format, column.formatOptions)?.filter ?? "text";
}
function isPercentColumn(column) {
  return column.format === "number" && column.formatOptions?.style === "percent";
}
function applyColumnDefinition(el, column) {
  if (column.width) {
    const minWidth = Number.parseInt(el.dataset.minWidth ?? "") || 0;
    el.setAttribute("width", String(Math.max(column.width, minWidth)));
  }
  if (column.class) {
    el.classList.add(...column.class.trim().split(/\s+/));
  }
  if (column.frozen === "start" || column.frozen === "end") {
    el.dataset.frozen = column.frozen;
  } else {
    delete el.dataset.frozen;
  }
  if (isColumnHidden(column)) {
    el.setAttribute("hidden", "");
    if (isColumnFolded(column)) {
      el.classList.add("dg-responsive-hidden");
    }
  }
  if (column.sortable === false && el.tagName === "TH") {
    el.classList.add("dg-not-sortable");
  }
}

// src/utils/dispatch.js
function dispatch(target, type, detail = {}, options = {}) {
  return target.dispatchEvent(new CustomEvent(type, { ...options, detail }));
}

// src/core/base-element.js
class BaseElement extends HTMLElement {
  #lifecycleVersion;
  constructor(options = {}) {
    super();
    this.options = Object.assign({}, this.defaultOptions, options);
    this.log("constructor");
    this.setup = false;
    this.rendered = false;
    this.fireEvents = true;
    this.#lifecycleVersion = 0;
    this._ready();
    this.log("ready");
  }
  get defaultOptions() {
    return {};
  }
  static get observedAttributes() {
    return [];
  }
  static template() {
    return "";
  }
  _ready() {}
  _connected() {}
  _disconnected() {}
  log(...data) {
    if (this.options.debug) {
      console.log(`[${this.getAttribute("id")}] `, ...data);
    }
  }
  handleEvent(event) {
    const handler = this[`on${event.type}`];
    if (typeof handler === "function") {
      handler.call(this, event);
    }
  }
  connectedCallback() {
    if (this.setup) {
      return;
    }
    this.setup = true;
    const lifecycleVersion = ++this.#lifecycleVersion;
    setTimeout(async () => {
      if (!this.isConnected || lifecycleVersion !== this.#lifecycleVersion) {
        return;
      }
      this.log("connectedCallback");
      if (!this.rendered) {
        const template = document.createElement("template");
        const ctor = this.constructor;
        template.innerHTML = ctor.template();
        this.appendChild(template.content.cloneNode(true));
        this.rendered = true;
      }
      await this._connected();
      if (!this.isConnected || lifecycleVersion !== this.#lifecycleVersion) {
        return;
      }
      dispatch(this, "connected");
    }, 0);
  }
  disconnectedCallback() {
    setTimeout(() => {
      if (!this.isConnected && this.setup) {
        this.#lifecycleVersion++;
        this.log("disconnectedCallback");
        this._disconnected();
        dispatch(this, "disconnected");
        this.setup = false;
      }
    }, 0);
  }
  attributeChanged(attributeName, newValue, oldValue) {}
  attributeChangedCallback(attributeName, oldValue, newValue) {
    if (oldValue === newValue) {
      return;
    }
    this.log(`attributeChangedCallback: ${attributeName}`);
    this.attributeChanged(attributeName, newValue, oldValue);
  }
}
var base_element_default = BaseElement;

// src/data-source.js
function encodeSearchParams(value, prefix = "", out = new URLSearchParams) {
  if (value === null || value === undefined) {
    return out;
  }
  if (Array.isArray(value)) {
    for (let i = 0;i < value.length; i++) {
      encodeSearchParams(value[i], `${prefix}[${i}]`, out);
    }
    return out;
  }
  if (typeof value === "object") {
    for (const key of Object.keys(value)) {
      encodeSearchParams(value[key], prefix ? `${prefix}[${key}]` : key, out);
    }
    return out;
  }
  let v = value;
  if (typeof v === "boolean") {
    v = v ? "true" : "false";
  }
  out.append(prefix, `${v}`);
  return out;
}
function isNumericValue(value) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    return false;
  }
  return Number.isFinite(Number(value));
}
function normalizeText(value) {
  return String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
function compareValues(left, right, numeric = isNumericValue(left) && isNumericValue(right)) {
  if (numeric) {
    return Number(left) - Number(right);
  }
  return `${left ?? ""}`.localeCompare(String(right), undefined, { sensitivity: "base" });
}
function matchesComparison(comparison, operator) {
  if (operator === "lt")
    return comparison < 0;
  if (operator === "lte")
    return comparison <= 0;
  if (operator === "gt")
    return comparison > 0;
  return comparison >= 0;
}
function matchesFilter(cell, state) {
  const operator = state.operator ?? "contains";
  const value = state.value;
  if (operator === "empty")
    return cell === "" || cell === null || cell === undefined;
  if (operator === "notEmpty")
    return cell !== "" && cell !== null && cell !== undefined;
  if (value === null || value === undefined || value === "")
    return true;
  const cellText = normalizeText(cell);
  const valueText = normalizeText(value);
  switch (operator) {
    case "eq":
    case "neq": {
      const cellBool = typeof value === "boolean" ? normalizeBoolean(cell) : null;
      const equal = typeof value === "boolean" ? cellBool === null ? `${cell}` === String(value) : cellBool === value : cellText === valueText;
      return operator === "eq" ? equal : !equal;
    }
    case "startsWith":
      return cellText.startsWith(valueText);
    case "notStartsWith":
      return !cellText.startsWith(valueText);
    case "endsWith":
      return cellText.endsWith(valueText);
    case "notEndsWith":
      return !cellText.endsWith(valueText);
    case "notContains":
      return !cellText.includes(valueText);
    case "lt":
    case "lte":
    case "gt":
    case "gte":
      return matchesComparison(compareValues(cell, value), operator);
    case "between": {
      if (!Array.isArray(value) || value.length !== 2)
        return true;
      const [min, max] = value;
      const numeric = isNumericValue(cell) && isNumericValue(min) && isNumericValue(max);
      return compareValues(cell, min, numeric) >= 0 && compareValues(cell, max, numeric) <= 0;
    }
    case "in":
      if (!Array.isArray(value) || !value.length)
        return true;
      return value.some((option) => {
        const cellBool = normalizeBoolean(cell);
        if (cellBool !== null) {
          const optionBool = normalizeBoolean(option);
          if (optionBool !== null)
            return optionBool === cellBool;
        }
        return normalizeText(option) === cellText;
      });
    default:
      return cellText.includes(valueText);
  }
}
function applyFilters(rows, filters) {
  if (!filters) {
    return rows.slice();
  }
  return rows.filter((item) => {
    for (const [field, filter] of Object.entries(filters)) {
      const state = typeof filter === "object" ? filter : { operator: "contains", value: filter };
      if (!matchesFilter(item[field], state))
        return false;
    }
    return true;
  });
}
function applySort(rows, sort) {
  if (!sort?.length) {
    return rows.slice();
  }
  const { field, direction } = sort[0];
  const dir = direction === "desc" ? -1 : 1;
  return rows.slice().sort((a, b) => {
    const emptyA = a[field] === null || a[field] === undefined || a[field] === "";
    const emptyB = b[field] === null || b[field] === undefined || b[field] === "";
    if (emptyA !== emptyB) {
      return emptyA ? 1 : -1;
    }
    if (emptyA) {
      return 0;
    }
    if (typeof a[field] === "number" && typeof b[field] === "number") {
      return (a[field] - b[field]) * dir;
    }
    return compareValues(a[field], b[field], false) * dir;
  });
}
function paginate(rows, page, pageSize) {
  const start = (page - 1) * pageSize;
  return rows.slice(start, start + pageSize);
}
function normalizeTotal(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === "bigint") {
    const asNumber = Number(value);
    return Number.isFinite(asNumber) && asNumber >= 0 ? asNumber : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const asNumber = Number(value);
    return Number.isFinite(asNumber) && asNumber >= 0 ? asNumber : null;
  }
  return null;
}
function parseResult(json) {
  if (Array.isArray(json)) {
    return { rows: json, total: json.length, hasMore: false, meta: {} };
  }
  const rows = Array.isArray(json?.rows) ? json.rows : [];
  return {
    rows,
    total: normalizeTotal(json?.total),
    ...typeof json?.hasMore === "boolean" ? { hasMore: json.hasMore } : {},
    meta: json?.meta ?? {}
  };
}
function applySearch(rows, search) {
  if (!search) {
    return rows;
  }
  const alternatives = search.split("|").map((alternative) => normalizeText(alternative.trim())).filter(Boolean);
  if (!alternatives.length) {
    return rows;
  }
  return rows.filter((row) => {
    for (const value of Object.values(row)) {
      if (value === null || value === undefined) {
        continue;
      }
      const type = typeof value;
      if (type !== "string" && type !== "number" && type !== "boolean" && type !== "bigint") {
        continue;
      }
      const cell = normalizeText(value);
      if (alternatives.some((alternative) => cell.includes(alternative))) {
        return true;
      }
    }
    return false;
  });
}

class FetchDataSource {
  constructor(url, { params = {}, serializeQuery, parseResponse, fetch: fetchOptions = {}, cacheBust = false } = {}) {
    this.url = url;
    this.params = params;
    this.serializeQuery = serializeQuery;
    this.parseResponse = parseResponse;
    this.fetchOptions = fetchOptions;
    this.cacheBust = cacheBust;
  }
  buildUrl(query) {
    const url = new URL(this.url, document.baseURI);
    const serialized = this.serializeQuery ? this.serializeQuery(query) : query;
    const merged = { ...serialized, ...this.params };
    encodeSearchParams(merged, "", url.searchParams);
    if (this.cacheBust) {
      url.searchParams.set("_", `${Date.now()}`);
    }
    return url;
  }
  async load(query, { signal } = {}) {
    const url = this.buildUrl(query);
    const requestSignal = signal ?? this.fetchOptions.signal ?? undefined;
    const fetchOptions = { ...this.fetchOptions, ...requestSignal ? { signal: requestSignal } : {} };
    let response;
    try {
      response = await fetch(url, fetchOptions);
    } catch (err) {
      if (requestSignal?.aborted) {
        throw err;
      }
      throw new Error("Network response error");
    }
    if (!response.ok) {
      const error = new Error(response.statusText || "Network response error");
      error.response = response;
      throw error;
    }
    const json = await response.json();
    return this.parseResponse ? this.parseResponse(json) : parseResult(json);
  }
}

class ArrayDataSource {
  constructor(rows = []) {
    this.rows = Array.isArray(rows) ? rows : [];
  }
  static async fromUrl(url, parseResponse) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(response.statusText || "Network response error");
    }
    const json = await response.json();
    const result = parseResponse ? parseResponse(json) : parseResult(json);
    return new ArrayDataSource(result.rows);
  }
  async load(query) {
    let rows = applyFilters(this.rows, query.filters);
    rows = applySearch(rows, query.search);
    rows = applySort(rows, query.sort);
    const total = rows.length;
    const page = query.page || 1;
    const pageSize = query.pageSize || 10;
    const start = (page - 1) * pageSize;
    const chunk = paginate(rows, page, pageSize);
    return {
      rows: chunk,
      total,
      hasMore: start + chunk.length < total,
      meta: { unfilteredTotal: this.rows.length }
    };
  }
  add(row) {
    this.rows.push(row);
  }
  remove(value, key) {
    const idx = this.rows.findIndex((row) => row[key] === value);
    if (idx === -1) {
      return false;
    }
    this.rows.splice(idx, 1);
    return true;
  }
}

// src/utils/attributes.js
function parseBooleanAttribute(value) {
  return value === "" || value === "true" || value === "1";
}
function parseIntegerListAttribute(value) {
  return value.split(",").map((item) => Number.parseInt(item, 10)).filter((item) => Number.isFinite(item));
}
function parseEnumAttribute(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}

// src/utils/normalizeData.js
function normalizeData(v) {
  if (v === "true") {
    return true;
  }
  if (v === "false") {
    return false;
  }
  if (v === "" || v === "null") {
    return null;
  }
  if (v === Number(v).toString()) {
    return Number(v);
  }
  if (v && typeof v.substring === "function" && ["[", "{"].includes(v.substring(0, 1))) {
    try {
      let val = v;
      if (val.indexOf('"') === -1) {
        val = val.replace(/'/g, '"');
      }
      try {
        return JSON.parse(val);
      } catch {
        return JSON.parse(decodeURIComponent(val));
      }
    } catch {
      console.error(`Failed to parse ${v}`);
      return {};
    }
  }
  return v;
}

// src/declarative-table.js
var DECLARATIVE_CELLS = /* @__PURE__ */ Symbol("dgDeclarativeCells");
var DECLARATIVE_HEADER = /* @__PURE__ */ Symbol("dgDeclarativeHeader");
function declarativeCells(row) {
  return row[DECLARATIVE_CELLS];
}
function declarativeHeaderContent(column) {
  return column[DECLARATIVE_HEADER];
}
function setDeclarativeCell(row, field, meta) {
  let cells = declarativeCells(row);
  if (!cells) {
    cells = {};
    Object.defineProperty(row, DECLARATIVE_CELLS, {
      value: cells,
      enumerable: false,
      configurable: true
    });
  }
  cells[field] = meta;
}
function parseDeclarativeTable(table) {
  const columns = [];
  const sort = [];
  const headerRow = table.querySelector("thead > tr:first-child");
  if (!headerRow) {
    return { columns, sort };
  }
  const ths = headerRow.querySelectorAll(":scope > th[data-field]");
  for (const th of ths) {
    const field = th.dataset.field;
    if (!field) {
      continue;
    }
    const column = { field, title: th.textContent.trim() };
    Object.defineProperty(column, DECLARATIVE_HEADER, {
      value: Array.from(th.childNodes),
      enumerable: true,
      configurable: true
    });
    if (th.dataset.sortable !== undefined) {
      column.sortable = parseBooleanAttribute(th.dataset.sortable);
    }
    if (th.dataset.filterable !== undefined) {
      column.filterable = parseBooleanAttribute(th.dataset.filterable);
    }
    if (th.dataset.wrap !== undefined) {
      column.wrap = parseBooleanAttribute(th.dataset.wrap);
    }
    if (th.dataset.filter && ["text", "select", "boolean", "number", "date"].includes(th.dataset.filter)) {
      column.filterType = th.dataset.filter;
    }
    if (th.dataset.filterPlaceholder !== undefined) {
      column.filterPlaceholder = th.dataset.filterPlaceholder;
    }
    if (th.dataset.firstFilterOption !== undefined) {
      column.firstFilterOption = { value: "", text: th.dataset.firstFilterOption };
    }
    if (th.dataset.responsive !== undefined) {
      const responsive = Number(th.dataset.responsive);
      if (Number.isFinite(responsive)) {
        column.responsive = responsive;
      }
    }
    if (th.dataset.frozen === "start" || th.dataset.frozen === "end") {
      column.frozen = th.dataset.frozen;
    }
    if (th.dataset.hidden !== undefined) {
      column.hidden = parseBooleanAttribute(th.dataset.hidden);
    }
    if (th.dataset.editable !== undefined) {
      column.editable = parseBooleanAttribute(th.dataset.editable);
    }
    if (th.dataset.editableType) {
      column.editableType = th.dataset.editableType;
    }
    if (th.dataset.transform) {
      column.transform = th.dataset.transform;
    }
    if (th.dataset.format) {
      column.format = th.dataset.format;
    }
    if (th.dataset.align && ["start", "center", "end"].includes(th.dataset.align)) {
      column.align = th.dataset.align;
    }
    if (th.dataset.width !== undefined) {
      const width = Number(th.dataset.width);
      if (Number.isFinite(width)) {
        column.width = width;
      }
    }
    if (th.dataset.minWidth !== undefined) {
      const minWidth = Number(th.dataset.minWidth);
      if (Number.isFinite(minWidth)) {
        column.minWidth = minWidth;
      }
    }
    const direction = th.dataset.sort;
    if (direction === "asc" || direction === "desc") {
      sort.push({ field, direction });
    }
    columns.push(column);
  }
  return { columns, sort };
}
function parseActionsCell(td) {
  const actions = [];
  const elements = td.querySelectorAll("[data-action]");
  for (const el of elements) {
    const name = el.dataset.action;
    if (!name) {
      continue;
    }
    const action = { name };
    const label = el.textContent.trim();
    if (label) {
      action.label = label;
    }
    const href = el.getAttribute("href");
    if (href) {
      action.href = href;
    }
    if (el.dataset.intent) {
      action.intent = el.dataset.intent;
    }
    if (el.dataset.confirm !== undefined) {
      action.confirm = el.dataset.confirm;
    }
    if (el.dataset.default !== undefined) {
      action.default = parseBooleanAttribute(el.dataset.default);
    }
    if (el.hasAttribute("disabled")) {
      action.disabled = true;
    }
    actions.push(action);
  }
  return actions;
}
function rowsFromTable(table, columns, rowKey = "id") {
  const tbody = table.querySelector("tbody");
  if (!tbody) {
    return [];
  }
  const rows = [];
  const trs = tbody.querySelectorAll(":scope > tr");
  for (const tr of trs) {
    const row = {};
    const tds = Array.from(tr.querySelectorAll(":scope > td")).filter((td) => !td.hasAttribute("data-actions"));
    for (let index = 0;index < columns.length; index++) {
      const column = columns[index];
      if (!column.field) {
        continue;
      }
      const td = tds[index];
      if (!td) {
        continue;
      }
      const raw = td.dataset.value;
      if (raw !== undefined) {
        row[column.field] = normalizeData(raw);
        setDeclarativeCell(row, column.field, {
          value: row[column.field],
          label: td.textContent.trim(),
          content: Array.from(td.childNodes)
        });
      } else {
        row[column.field] = td.textContent.trim();
      }
    }
    const actionsCell = tr.querySelector(":scope > td[data-actions]");
    if (actionsCell) {
      const actions = parseActionsCell(actionsCell);
      if (actions.length) {
        row.$actions = actions;
      }
    }
    if (tr.dataset.rowKey !== undefined && typeof rowKey === "string") {
      row[rowKey] = tr.dataset.rowKey;
    }
    rows.push(row);
  }
  return rows;
}

// src/filter-query.js
var TEXT_FILTER_OPERATORS = [
  [">=", "gte"],
  ["<=", "lte"],
  ["!=", "neq"],
  [">", "gt"],
  ["<", "lt"],
  ["=", "eq"]
];
var FILTER_OPERATOR_TOKENS = Object.fromEntries(TEXT_FILTER_OPERATORS.map(([token, operator]) => [operator, token]));
var DATE_COMPARISON_RULES = {
  gt: { bound: "end", upper: true },
  gte: { bound: "start", upper: false },
  lt: { bound: "start", upper: false },
  lte: { bound: "end", upper: true }
};
var CONTROL_TEXT_OPERATORS = new Set([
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
  "gte"
]);
var CONTROL_DATE_OPERATORS = new Set([
  "eq",
  "neq",
  "startsWith",
  "notStartsWith",
  "lt",
  "lte",
  "gt",
  "gte",
  "between"
]);
var LEADING_QUERY_CHARS = "!=<>%";
function isEscapedAt(value, index) {
  let slashes = 0;
  for (let i = index - 1;i >= 0 && value[i] === "\\"; i--) {
    slashes++;
  }
  return slashes % 2 === 1;
}
function unescapeFilterQueryText(value) {
  let result = "";
  for (let i = 0;i < value.length; i++) {
    if (value[i] === "\\" && i + 1 < value.length) {
      result += value[i + 1];
      i++;
      continue;
    }
    result += value[i];
  }
  return result;
}
function escapePatternText(value) {
  let result = "";
  for (let i = 0;i < value.length; i++) {
    const char = value[i];
    if (char === "\\") {
      result += "\\\\";
      continue;
    }
    if (i === 0 && LEADING_QUERY_CHARS.includes(char) || char === "%" && i === value.length - 1) {
      result += `\\${char}`;
      continue;
    }
    result += char;
  }
  return result;
}
function parsePatternFilter(value, containsOperator, startsWithOperator, endsWithOperator) {
  const hasLeadingPercent = value.startsWith("%");
  const hasTrailingPercent = value.endsWith("%") && !isEscapedAt(value, value.length - 1);
  if (value.length > 2 && hasLeadingPercent && hasTrailingPercent) {
    return { operator: containsOperator, value: unescapeFilterQueryText(value.slice(1, -1)) };
  }
  if (value.length > 1 && hasTrailingPercent) {
    return { operator: startsWithOperator, value: unescapeFilterQueryText(value.slice(0, -1)) };
  }
  if (value.length > 1 && hasLeadingPercent) {
    return { operator: endsWithOperator, value: unescapeFilterQueryText(value.slice(1)) };
  }
  return { operator: containsOperator, value: unescapeFilterQueryText(value) };
}
var DATE_PATTERN = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}
function pad2(value) {
  return String(value).padStart(2, "0");
}
function parseCanonicalDateFragment(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    return null;
  }
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  const year = Number(yearText);
  if (!monthText) {
    return {
      precision: "year",
      raw: yearText,
      start: `${yearText}-01-01`,
      end: `${yearText}-12-31`
    };
  }
  const month = Number(monthText);
  if (month < 1 || month > 12) {
    return null;
  }
  const prefix = `${yearText}-${monthText}`;
  const lastDay = daysInMonth(year, month);
  if (!dayText) {
    return {
      precision: "month",
      raw: prefix,
      start: `${prefix}-01`,
      end: `${prefix}-${pad2(lastDay)}`
    };
  }
  const day = Number(dayText);
  if (day < 1 || day > lastDay) {
    return null;
  }
  return { precision: "day", raw: value, start: value, end: value };
}
function fallbackDateFilter(operator, value) {
  if (operator === "eq") {
    return { operator: "startsWith", value };
  }
  return { operator, value };
}
function readLeadingOperator(value) {
  for (const [token, operator] of TEXT_FILTER_OPERATORS) {
    if (!value.startsWith(token)) {
      continue;
    }
    const nextValue = value.slice(token.length);
    return { complete: Boolean(nextValue), operator, value: nextValue };
  }
  return null;
}
function compressDateRange(start, end) {
  if (start === end) {
    return parseCanonicalDateFragment(start)?.precision === "day" ? start : null;
  }
  const lower = compressDateBound(start, false);
  const upper = compressDateBound(end, true);
  return lower && lower === upper ? lower : null;
}
function compressDateBound(value, upper) {
  const fragment = parseCanonicalDateFragment(value);
  if (fragment?.precision !== "day") {
    return null;
  }
  const [year, month, day] = value.split("-");
  if (upper) {
    if (month === "12" && day === "31") {
      return year;
    }
    if (Number(day) === daysInMonth(Number(year), Number(month))) {
      return `${year}-${month}`;
    }
  } else {
    if (month === "01" && day === "01") {
      return year;
    }
    if (day === "01") {
      return `${year}-${month}`;
    }
  }
  return null;
}
function parseTextFilterQuery(value) {
  const leading = readLeadingOperator(value);
  if (leading?.complete) {
    return { operator: leading.operator, value: leading.value };
  }
  if (leading) {
    return { operator: "contains", value };
  }
  if (value.startsWith("!") && value.length > 1) {
    return parsePatternFilter(value.slice(1), "notContains", "notStartsWith", "notEndsWith");
  }
  return parsePatternFilter(value, "contains", "startsWith", "endsWith");
}
function parseDateFilterQuery(value) {
  const leading = readLeadingOperator(value);
  if (leading && !leading.complete) {
    return fallbackDateFilter("eq", value);
  }
  const operator = leading?.operator ?? "eq";
  const rawValue = leading?.value ?? value;
  const fragment = parseCanonicalDateFragment(rawValue);
  if (!fragment) {
    return fallbackDateFilter(operator, rawValue);
  }
  if (operator === "eq") {
    if (fragment.precision === "day") {
      return { operator: "eq", value: fragment.start };
    }
    return { operator: "between", value: [fragment.start, fragment.end] };
  }
  if (operator === "neq") {
    if (fragment.precision === "day") {
      return { operator: "neq", value: fragment.start };
    }
    return { operator: "notStartsWith", value: fragment.raw };
  }
  const rule = DATE_COMPARISON_RULES[operator];
  return { operator, value: rule ? fragment[rule.bound] : rawValue };
}
function formatTextFilterQuery(filter) {
  if (!filter) {
    return "";
  }
  const value = filter.value;
  if (value === undefined || value === null) {
    return "";
  }
  const text = String(value);
  const token = FILTER_OPERATOR_TOKENS[filter.operator];
  if (token) {
    return `${token}${text}`;
  }
  const pattern = escapePatternText(text);
  switch (filter.operator) {
    case "notContains":
      return `!${pattern}`;
    case "notStartsWith":
      return `!${pattern}%`;
    case "notEndsWith":
      return `!%${pattern}`;
    case "startsWith":
      return `${pattern}%`;
    case "endsWith":
      return `%${pattern}`;
    default:
      return pattern;
  }
}
function formatDateFilterQuery(filter) {
  if (!filter) {
    return "";
  }
  if (filter.operator === "between" && Array.isArray(filter.value) && filter.value.length === 2) {
    return compressDateRange(String(filter.value[0]), String(filter.value[1])) ?? "";
  }
  const value = filter.value;
  if (value === undefined || value === null) {
    return "";
  }
  const text = String(value);
  const rule = DATE_COMPARISON_RULES[filter.operator];
  if (rule) {
    return `${FILTER_OPERATOR_TOKENS[filter.operator]}${compressDateBound(text, rule.upper) ?? text}`;
  }
  switch (filter.operator) {
    case "eq":
      return parseCanonicalDateFragment(text)?.precision === "day" ? text : `=${text}`;
    case "neq":
      return `!=${text}`;
    case "notStartsWith":
      return `!=${text}`;
    case "startsWith":
      return text;
    default:
      return text;
  }
}
function filterControlText(mode, percent, filter) {
  if (mode === "text") {
    return formatTextFilterQuery(filter);
  }
  if (mode === "number") {
    return formatTextFilterQuery({ operator: filter.operator, value: visibleNumber(filter.value, percent) });
  }
  if (mode === "date") {
    return formatDateFilterQuery(filter);
  }
  return String(visibleNumber(filter.value, percent) ?? "");
}
function filterControlCanRepresent(mode, percent, filter, options = []) {
  const value = filter.value;
  const scalar = value !== undefined && value !== null && value !== "" && !Array.isArray(value);
  if (mode === "multi") {
    return filter.operator === "in" && Array.isArray(value) && value.length > 0 && value.every((item) => options.some((option) => String(option.value) === String(item)));
  }
  if (mode === "boolean") {
    const controlValue = filterControlText(mode, percent, filter);
    return filter.operator === "eq" && (controlValue === "true" || controlValue === "false");
  }
  if (mode === "select") {
    const controlValue = filterControlText(mode, percent, filter);
    return filter.operator === "eq" && scalar && options.some((option) => String(option.value) === controlValue);
  }
  if (mode === "date") {
    return CONTROL_DATE_OPERATORS.has(filter.operator) && formatDateFilterQuery(filter) !== "";
  }
  return CONTROL_TEXT_OPERATORS.has(filter.operator) && scalar;
}
function visibleNumber(value, percent) {
  const number = Number(value);
  return percent && value !== null && value !== "" && Number.isFinite(number) ? Number((number * 100).toPrecision(15)) : value;
}
function filterDisplayText(filter, { type, percent, options, labels }) {
  if (filter.operator === "empty") {
    return labels.filterEmpty;
  }
  if (filter.operator === "notEmpty") {
    return labels.filterNotEmpty;
  }
  if (filter.operator === "between" && Array.isArray(filter.value)) {
    return filter.value.map((value) => visibleNumber(value, percent)).join("–");
  }
  if (type !== "boolean" && type !== "select") {
    return filterControlText(type, percent, filter);
  }
  let text = "";
  if (type === "boolean") {
    text = String(filter.value) === "true" ? labels.booleanTrue : labels.booleanFalse;
  } else {
    const values = Array.isArray(filter.value) ? filter.value : [filter.value];
    text = values.map((value) => `${options.find((option) => `${option.value}` === `${value}`)?.text ?? value}`).join(", ");
  }
  return filter.operator === "eq" || filter.operator === "in" ? text : prefixedOperator(filter.operator, text);
}
function prefixedOperator(operator, text) {
  switch (operator) {
    case "neq":
      return `!=${text}`;
    case "lt":
      return `<${text}`;
    case "lte":
      return `<=${text}`;
    case "gt":
      return `>${text}`;
    case "gte":
      return `>=${text}`;
    default:
      return `${operator} ${text}`;
  }
}

// src/labels.js
var DEFAULT_LABELS = {
  itemsPerPage: "Items per page",
  gotoPage: "Go to page",
  gotoFirstPage: "Go to first page",
  gotoPrevPage: "Go to previous page",
  gotoNextPage: "Go to next page",
  gotoLastPage: "Go to last page",
  pageRange: "{from}–{to} of {total}",
  pageStatus: "Page {page} of {pages}",
  resultCount: "Total: {count}",
  loadMore: "Load more",
  loadedCount: "{count} of {total}",
  loadedCountUnknown: "{count} loaded",
  selectedCount: "{count} selected",
  selectAll: "Select all rows",
  selectRow: "Select {row}",
  selectionActions: "Selection actions",
  selectAllResults: "Select all {total}",
  selectAllMatching: "Select all matching",
  allSelected: "All selected",
  allSelectedExcept: "All selected except {count}",
  clearSelection: "Clear selection",
  toggleActions: "Toggle row actions",
  showDetails: "Show details for {row}",
  hideDetails: "Hide details for {row}",
  closeDialog: "Close dialog",
  showHiddenColumns: "Show additional columns for {row}",
  hideHiddenColumns: "Hide additional columns for {row}",
  resizeColumn: "Resize column",
  columnActions: "Actions for {column}",
  sortAscending: "Sort ascending",
  sortDescending: "Sort descending",
  clearSort: "Clear sorting",
  clearFilter: "Clear filter",
  hideColumn: "Hide column",
  moveColumnLeft: "Move left",
  moveColumnRight: "Move right",
  fitColumn: "Fit to content",
  columns: "Columns",
  columnFolded: "{column} (in details)",
  filters: "Filters",
  filterColumn: "Filter…",
  filterChip: "{column}: {value}",
  filterEmpty: "empty",
  filterNotEmpty: "not empty",
  activeFilters: "Active filters",
  removeFilter: "Remove filter {filter}",
  clearFilters: "Clear filters",
  search: "Search",
  noData: "No data",
  noResults: 'No results for "{query}"',
  loading: "Loading…",
  areYouSure: "Are you sure?",
  networkError: "Network response error",
  booleanTrue: "Yes",
  booleanFalse: "No"
};

// src/query-state.js
function normalizeQuery(query) {
  const q = query || {};
  const page = Math.floor(Number(q.page)) || 1;
  const pageSize = Math.floor(Number(q.pageSize)) || 10;
  const search = typeof q.search === "string" ? q.search : "";
  const sort = Array.isArray(q.sort) ? q.sort.filter((item) => item?.field).map((item) => ({
    field: String(item.field),
    direction: item.direction === "desc" ? "desc" : "asc"
  })) : [];
  const filters = {};
  if (q.filters && typeof q.filters === "object") {
    for (const [key, filter] of Object.entries(q.filters)) {
      if (filter === null || filter === undefined) {
        continue;
      }
      let operator;
      let value;
      if (typeof filter === "object") {
        operator = filter.operator;
        if (!operator) {
          continue;
        }
        value = filter.value;
      } else {
        operator = "contains";
        value = filter;
      }
      const hasValue = value !== undefined && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0);
      if (hasValue || operator === "empty" || operator === "notEmpty") {
        const stored = Array.isArray(value) ? [...value] : value;
        filters[key] = hasValue ? { operator, value: stored } : { operator };
      }
    }
  }
  return { page: Math.max(1, page), pageSize: Math.max(1, pageSize), search, sort, filters };
}
function sameQuery(a, b) {
  try {
    return canonicalQuery(a) === canonicalQuery(b);
  } catch {
    return false;
  }
}
function canonicalQuery(query) {
  const q = normalizeQuery(query);
  const filters = Object.keys(q.filters).sort().map((key) => [key, q.filters[key]]);
  return JSON.stringify([q.page, q.pageSize, q.search, q.sort, filters]);
}

// src/state-block.js
var SELECTOR = ':scope > script[type="application/json"][data-state]';
function readStateBlock(host) {
  const scripts = host.querySelectorAll(SELECTOR);
  if (scripts.length === 0) {
    return null;
  }
  if (scripts.length > 1) {
    warn("only one direct data-state block is allowed; all ignored");
    return {};
  }
  let value;
  try {
    value = JSON.parse(scripts[0].textContent || "");
  } catch {
    warn("data-state must contain valid JSON; ignored");
    return {};
  }
  if (!isObject(value)) {
    warn("data-state must contain a JSON object; ignored");
    return {};
  }
  const state = {};
  if (value.initialQuery !== undefined) {
    if (!isQuery(value.initialQuery)) {
      warn("data-state initialQuery is malformed; block ignored");
      return {};
    }
    state.initialQuery = value.initialQuery;
  }
  if (value.initialResult !== undefined) {
    if (isResult(value.initialResult)) {
      state.initialResult = value.initialResult;
    } else {
      warn("data-state initialResult is malformed; the page will be loaded");
    }
  }
  return state;
}
function warn(message) {
  console.warn(`data-grid: ${message}`);
}
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function isPositiveInteger(value) {
  return Number.isInteger(value) && value >= 1;
}
function isQuery(query) {
  if (!isObject(query)) {
    return false;
  }
  const { page, pageSize, search, sort, filters } = query;
  if (page !== undefined && !isPositiveInteger(page))
    return false;
  if (pageSize !== undefined && !isPositiveInteger(pageSize))
    return false;
  if (search !== undefined && typeof search !== "string")
    return false;
  if (sort !== undefined && !(Array.isArray(sort) && sort.every((entry) => isObject(entry) && typeof entry.field === "string" && entry.field !== "" && (entry.direction === undefined || entry.direction === "asc" || entry.direction === "desc")))) {
    return false;
  }
  if (filters !== undefined) {
    if (!(isObject(filters) && Object.values(filters).every(isFilter))) {
      return false;
    }
  }
  return true;
}
function isFilter(filter) {
  return isObject(filter) && typeof filter.operator === "string" && filter.operator !== "";
}
function isResult(result) {
  return isObject(result) && Array.isArray(result.rows) && result.rows.every(isObject) && (result.hasMore === undefined || typeof result.hasMore === "boolean") && (result.meta === undefined || isObject(result.meta));
}

// src/utils/addSelectOption.js
function addSelectOption(el, value, label, checked = false) {
  const opt = document.createElement("option");
  const text = String(label);
  opt.value = `${value}`;
  if (checked) {
    opt.selected = true;
  }
  opt.label = text;
  opt.text = text;
  el.appendChild(opt);
}

// src/utils/applyContent.js
function applyContent(el, content) {
  if (content === undefined || content === null) {
    return;
  }
  if (content instanceof Node) {
    el.appendChild(content);
    return;
  }
  if (typeof content === "object" && content.html !== undefined) {
    el.innerHTML = content.html;
    return;
  }
  el.textContent = content;
}

// src/utils/camelize.js
function camelize(str) {
  return str.toLowerCase().replace(/[^a-zA-Z0-9]+(.)/g, (m, chr) => chr.toUpperCase());
}

// src/utils/safeUrl.js
var UNSAFE_URL_PROTOCOLS = new Set(["data:", "javascript:", "vbscript:"]);
function isSafeUrl(value, { allowData = false } = {}) {
  if (value === null || value === undefined) {
    return false;
  }
  try {
    const protocol = new URL(String(value), document.baseURI).protocol.toLowerCase();
    if (protocol === "data:") {
      return allowData;
    }
    return !UNSAFE_URL_PROTOCOLS.has(protocol);
  } catch {
    return false;
  }
}

// src/utils/cellTemplate.js
var UNSAFE_ELEMENTS = new Set(["SCRIPT", "STYLE"]);
var URL_ATTRIBUTES = new Set(["href", "src", "action", "formaction", "xlink:href"]);
var DATA_URL_ELEMENTS = new Set(["IMG", "SOURCE", "VIDEO", "AUDIO", "TRACK"]);
var VALUE_BINDING = '[data-dg-text="value"]';
function isScalar(value) {
  const type = typeof value;
  return type === "string" || type === "number" || type === "boolean" || type === "bigint";
}
function templateText(value) {
  return isScalar(value) ? String(value) : "";
}
function isSafeCellTemplate(template) {
  for (const element of template.content.querySelectorAll("*")) {
    if (UNSAFE_ELEMENTS.has(element.tagName.toUpperCase())) {
      return false;
    }
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      if (/^on/i.test(name)) {
        return false;
      }
      if (URL_ATTRIBUTES.has(name)) {
        const allowData = name === "src" && DATA_URL_ELEMENTS.has(element.tagName);
        if (!isSafeUrl(attribute.value, { allowData })) {
          return false;
        }
      }
    }
  }
  return true;
}
function collectCellTemplates(root) {
  const templates = new Map;
  const rejected = [];
  const duplicates = [];
  for (const element of root.querySelectorAll(":scope > template[data-cell]")) {
    if (!(element instanceof HTMLTemplateElement)) {
      continue;
    }
    const field = element.dataset.cell;
    if (!field) {
      continue;
    }
    if (!isSafeCellTemplate(element)) {
      rejected.push({ field, template: element });
      continue;
    }
    if (templates.has(field)) {
      duplicates.push(field);
    }
    templates.set(field, element);
  }
  return { templates, rejected, duplicates };
}
function applyCellTemplate(target, template, value) {
  const fragment = template.content.cloneNode(true);
  const text = templateText(value);
  for (const element of fragment.querySelectorAll(VALUE_BINDING)) {
    element.textContent = text;
  }
  if (isScalar(value)) {
    target.dataset.value = text;
  } else {
    target.removeAttribute("data-value");
  }
  target.replaceChildren(fragment);
}

// src/utils/getTextWidth.js
var canvas;
function getTextWidth(text, el = document.body, withPadding = false) {
  const styles = window.getComputedStyle(el || document.createElement("div"));
  const fontWeight = styles.getPropertyValue("font-weight") || "normal";
  const fontSize = styles.getPropertyValue("font-size") || "1rem";
  const fontFamily = styles.getPropertyValue("font-family") || "Arial";
  let padding = 0;
  if (withPadding) {
    const paddingLeft = styles.getPropertyValue("padding-left") || "0";
    const paddingRight = styles.getPropertyValue("padding-right") || "0";
    padding = Number.parseInt(paddingLeft) + Number.parseInt(paddingRight);
  }
  if (!canvas) {
    canvas = document.createElement("canvas");
  }
  const context = canvas.getContext("2d");
  context.font = `${fontWeight} ${fontSize} ${fontFamily}`;
  const metrics = context.measureText(text);
  return Math.floor(metrics.width) + padding;
}

// src/utils/columnWidth.js
var MIN_COLUMN_WIDTH = 40;
function getColumnMinWidth(th) {
  const renderedMin = Number.parseFloat(th.dataset.minWidth ?? "");
  return Math.max(MIN_COLUMN_WIDTH, Number.isFinite(renderedMin) ? renderedMin : 0);
}
function measureColumnContent(grid, column, min, max) {
  if (max <= 0 || !column.field || !grid.rows.length) {
    return;
  }
  const id = grid.getColumnId(column);
  const cells = [
    ...grid.tbody?.querySelectorAll(":scope > tr.dg-data-row:not([hidden]) > td[data-column-id]") ?? []
  ].filter((cell) => cell.getAttribute("data-column-id") === id);
  if (!cells.length) {
    return;
  }
  let width = 0;
  for (const td of cells) {
    width = Math.max(width, getTextWidth(`${td.textContent}0000`, td, true));
  }
  return Math.max(min, Math.min(max, width));
}
function commitColumnWidth(grid, th, width) {
  if (!Number.isFinite(width)) {
    return;
  }
  th.setAttribute("width", String(width));
  const id = th.getAttribute("data-column-id");
  const column = grid.options.columns.find((c) => grid.getColumnId(c) === id);
  if (column) {
    column.width = width;
  }
  grid.queueFrozenSync();
  dispatch(grid, "columnResized", { id, col: th.getAttribute("field"), width: th.getAttribute("width") });
}

// src/utils/controlClasses.js
function tokens(value) {
  return typeof value === "string" ? [...new Set(value.trim().split(/\s+/).filter(Boolean))].filter((token) => token !== "dg-skin") : [];
}
function normalizeControlClasses(value) {
  const result = {};
  for (const role of ["button", "action", "input", "select", "check", "radio"]) {
    if (value && Object.hasOwn(value, role))
      result[role] = tokens(value[role]).join(" ");
  }
  return result;
}
var controls = new WeakMap;
function styleControl(grid, element, role, extra = "") {
  const previous = controls.get(element);
  if (previous)
    for (const token of previous.applied)
      element.classList.remove(token);
  const structural = new Set(element.classList);
  const classes = tokens(`${grid.controlClasses[role]} ${extra}`);
  element.classList.toggle("dg-skin", classes.length === 0);
  element.classList.add(...classes);
  element.dataset.dgControl = role;
  controls.set(element, { role, extra, applied: classes.filter((token) => !structural.has(token)) });
  if (element.matches(".dg-search")) {
    element.parentElement?.classList.toggle("dg-host-input", classes.length > 0);
  }
  if (element.matches(".dg-select-per-page")) {
    element.parentElement?.classList.toggle("dg-host-select", classes.length > 0);
  }
}
function refreshControlClasses(grid) {
  for (const element of grid.querySelectorAll("[data-dg-control]")) {
    if (!(element instanceof HTMLElement) || !grid.ownsControl(element))
      continue;
    const state = controls.get(element);
    if (state)
      styleControl(grid, element, state.role, state.extra);
  }
}
function setIconLabel(button, label, ...extra) {
  const doc = button.ownerDocument;
  const icon = doc.createElement("span");
  icon.className = "dg-control-icon";
  icon.setAttribute("aria-hidden", "true");
  const text = doc.createElement("span");
  text.className = "dg-visually-hidden";
  text.textContent = label;
  button.replaceChildren(icon, text, ...extra);
  button.title = label;
}

// src/utils/debounce.js
function debounce(handler, timeout = 300) {
  let timer = null;
  let lastArgs = null;
  const fn = (...args) => {
    lastArgs = args;
    if (timer !== null) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      lastArgs = null;
      handler(...args);
    }, timeout);
  };
  fn.cancel = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    lastArgs = null;
  };
  fn.flush = () => {
    if (timer === null) {
      return;
    }
    clearTimeout(timer);
    timer = null;
    const args = lastArgs ?? [];
    lastArgs = null;
    handler(...args);
  };
  fn.pending = () => timer !== null;
  return fn;
}

// src/utils/events.js
function on(target, types, listener, options) {
  for (const type of types) {
    target.addEventListener(type, listener, options);
  }
}
function off(target, types, listener, options) {
  for (const type of types) {
    target.removeEventListener(type, listener, options);
  }
}

// node_modules/@lekoala/floating/src/floating.js
function crossAxisFor(side) {
  return side === "top" || side === "bottom" ? "x" : "y";
}
var OPPOSITE = { top: "bottom", bottom: "top", left: "right", right: "left" };
var PLACEMENTS = new Set(Object.keys(OPPOSITE).flatMap((side) => [side, `${side}-start`, `${side}-end`]));
var COORDINATE_SPACES = new Set(["viewport", "document"]);
function parsePlacement(placement) {
  if (!PLACEMENTS.has(placement))
    throw new TypeError(`Unknown placement: ${placement}`);
  const [side, align = null] = placement.split("-");
  return { side, align, crossAxis: crossAxisFor(side) };
}
function computeCoords(reference, floating, side, align, rtl, distance) {
  const crossAxis = crossAxisFor(side);
  const commonX = reference.x + reference.width / 2 - floating.width / 2;
  const commonY = reference.y + reference.height / 2 - floating.height / 2;
  const commonAlign = reference[crossAxis === "x" ? "width" : "height"] / 2 - floating[crossAxis === "x" ? "width" : "height"] / 2;
  let coords;
  switch (side) {
    case "top":
      coords = { x: commonX, y: reference.y - floating.height - distance };
      break;
    case "bottom":
      coords = { x: commonX, y: reference.y + reference.height + distance };
      break;
    case "right":
      coords = { x: reference.x + reference.width + distance, y: commonY };
      break;
    case "left":
      coords = { x: reference.x - floating.width - distance, y: commonY };
      break;
    default:
      coords = { x: reference.x, y: reference.y };
  }
  if (align === "start" || align === "end") {
    const direction = (rtl && crossAxis === "x" ? -1 : 1) * (align === "end" ? 1 : -1);
    coords[crossAxis] += commonAlign * direction;
  }
  return coords;
}
var OVERFLOW_EPSILON = 0.001;
function overflowOn(position, size, start, end) {
  const overflow = Math.max(start - position, 0) + Math.max(position + size - end, 0);
  return overflow < OVERFLOW_EPSILON ? 0 : overflow;
}
function isRTL(reference) {
  const win = reference.ownerDocument?.defaultView;
  if (win && reference instanceof win.Element) {
    return win.getComputedStyle(reference).direction === "rtl";
  }
  return "dir" in reference && reference.dir === "rtl";
}
var STABLE_SCROLLBAR_MAX_WIDTH = 25;
function getViewportBoundary(doc) {
  const win = doc.defaultView;
  if (!win)
    return null;
  const docEl = doc.documentElement;
  const visualViewport = win.visualViewport;
  const x = visualViewport?.offsetLeft || 0;
  const y = visualViewport?.offsetTop || 0;
  let width = visualViewport?.width || docEl.clientWidth || win.innerWidth;
  const height = visualViewport?.height || docEl.clientHeight || win.innerHeight;
  const reserved = doc.compatMode === "BackCompat" ? width - docEl.clientWidth : docEl.clientWidth - docEl.offsetWidth;
  if (reserved > 0 && reserved <= STABLE_SCROLLBAR_MAX_WIDTH) {
    const gutter = win.getComputedStyle?.(docEl).scrollbarGutter;
    if (gutter && gutter !== "auto")
      width -= reserved;
  }
  return { x, y, width, height, right: x + width, bottom: y + height };
}
function getBoundary(reference, options) {
  return options.scope ? options.scope.getBoundingClientRect() : getViewportBoundary(reference.ownerDocument);
}
function clampToBoundary(position, size, start, end, padding) {
  const paddedMin = start + padding;
  const paddedMax = end - size - padding;
  const fitsPadded = paddedMax >= paddedMin;
  const min = fitsPadded ? paddedMin : start;
  const max = fitsPadded ? paddedMax : end - size;
  return Math.max(min, Math.min(position, max));
}
function arrowPercent(referenceCenter, boxStart, size) {
  if (!size)
    return 50;
  const percent = (referenceCenter - boxStart) / size * 100;
  return Math.round(Math.min(100, Math.max(0, percent)) * 1000) / 1000;
}
function isOutsideBoundary(rects, boundary) {
  for (let i = 0;i < rects.length; i++) {
    const rect = rects[i];
    if (rect.right >= boundary.x && rect.left <= boundary.right && rect.bottom >= boundary.y && rect.top <= boundary.bottom) {
      return false;
    }
  }
  return true;
}
function getAvailableHeight(referenceRect, side, boundary, distance, padding) {
  if (side === "top") {
    return Math.max(0, referenceRect.top - boundary.y - distance - padding);
  }
  if (side === "bottom") {
    return Math.max(0, boundary.bottom - referenceRect.bottom - distance - padding);
  }
  return Math.max(0, boundary.height - padding * 2);
}
function isVisible(element) {
  if (element.hidden)
    return false;
  if (typeof element.checkVisibility === "function")
    return element.checkVisibility();
  return element.getClientRects().length > 0;
}
function getLayoutSize(element) {
  const width = element.offsetWidth;
  const height = element.offsetHeight;
  if (width && height)
    return { width, height };
  const rect = element.getBoundingClientRect();
  return { width: width || rect.width, height: height || rect.height };
}
function sameSize(a, b) {
  return a.width === b.width && a.height === b.height;
}
var trackers = new WeakMap;
var TYPE_PRIORITY = { scroll: 0, resize: 1, "element-resize": 2 };
function createTracker(doc) {
  const win = doc.defaultView;
  if (!win)
    throw new TypeError("floating must belong to a document with a browsing context");
  const subscriptions = new Set;
  const pending = new Map;
  const ResizeObserverCtor = win.ResizeObserver;
  let tick = false;
  let listening = false;
  const visualViewport = win.visualViewport;
  function queue(subscription, type) {
    const current = pending.get(subscription);
    if (current === undefined || TYPE_PRIORITY[type] > TYPE_PRIORITY[current]) {
      pending.set(subscription, type);
    }
  }
  function scheduleFlush() {
    if (tick)
      return;
    tick = true;
    win.requestAnimationFrame(() => {
      const notifications = [...pending];
      pending.clear();
      tick = false;
      for (const [subscription, type] of notifications) {
        if (!subscriptions.has(subscription) || !subscription.floating.isConnected)
          continue;
        try {
          subscription.callback({ type });
        } catch (error) {
          reportError(error);
        }
      }
    });
  }
  function reportError(error) {
    if (typeof win.reportError === "function")
      win.reportError(error);
    else
      win.setTimeout(() => {
        throw error;
      });
  }
  function notifyAll(type) {
    for (const subscription of subscriptions)
      queue(subscription, type);
    scheduleFlush();
  }
  function observeSizes(subscription) {
    if (!ResizeObserverCtor)
      return null;
    const { reference, floating } = subscription;
    const measure = (element) => element === reference ? element.getBoundingClientRect() : getLayoutSize(element);
    const initialSizes = new Map;
    const observer = new ResizeObserverCtor((entries) => {
      let changed = false;
      for (const { target } of entries) {
        const initial = initialSizes.get(target);
        initialSizes.delete(target);
        if (!initial || !sameSize(initial, measure(target)))
          changed = true;
      }
      if (!changed)
        return;
      queue(subscription, "element-resize");
      scheduleFlush();
    });
    for (const element of new Set([reference, floating])) {
      if (!element)
        continue;
      initialSizes.set(element, measure(element));
      observer.observe(element, { box: "border-box" });
    }
    return observer;
  }
  const onScroll = () => notifyAll("scroll");
  const onResize = () => notifyAll("resize");
  function startListening() {
    if (listening)
      return;
    doc.addEventListener("scroll", onScroll, { passive: true, capture: true });
    win.addEventListener("resize", onResize, { passive: true });
    visualViewport?.addEventListener("scroll", onScroll, { passive: true });
    visualViewport?.addEventListener("resize", onResize, { passive: true });
    listening = true;
  }
  function stopListening() {
    if (!listening)
      return;
    doc.removeEventListener("scroll", onScroll, { capture: true });
    win.removeEventListener("resize", onResize);
    visualViewport?.removeEventListener("scroll", onScroll);
    visualViewport?.removeEventListener("resize", onResize);
    listening = false;
  }
  return {
    add(reference, floating, callback) {
      const subscription = { reference, floating, callback };
      subscriptions.add(subscription);
      startListening();
      const observer = observeSizes(subscription);
      let stopped = false;
      return () => {
        if (stopped)
          return;
        stopped = true;
        subscriptions.delete(subscription);
        pending.delete(subscription);
        observer?.disconnect();
        if (subscriptions.size === 0)
          stopListening();
      };
    }
  };
}
function trackerFor(element) {
  const doc = element.ownerDocument;
  let tracker = trackers.get(doc);
  if (!tracker) {
    tracker = createTracker(doc);
    trackers.set(doc, tracker);
  }
  return tracker;
}
function autoUpdate(reference, floating, callback) {
  if (!floating?.ownerDocument) {
    throw new TypeError("autoUpdate() expects a floating HTMLElement");
  }
  if (reference && reference.ownerDocument !== floating.ownerDocument) {
    throw new TypeError("reference and floating must belong to the same document");
  }
  if (typeof callback !== "function")
    throw new TypeError("callback must be a function");
  return trackerFor(floating).add(reference, floating, callback);
}
function positionOnce(reference, floating, options) {
  const placement = options.placement === undefined ? "bottom-start" : options.placement;
  let { side, align, crossAxis } = parsePlacement(placement);
  const coordinateSpace = options.coordinateSpace === undefined ? "viewport" : options.coordinateSpace;
  if (!COORDINATE_SPACES.has(coordinateSpace)) {
    throw new TypeError(`Unknown coordinateSpace: ${coordinateSpace}`);
  }
  if (!isVisible(floating))
    return null;
  const distance = options.distance || 0;
  const flip = options.flip !== false;
  const shift = options.shift !== false;
  const shiftPadding = options.shiftPadding ?? 4;
  const rtl = align ? isRTL(reference) : false;
  const rects = reference.getClientRects();
  if (!rects.length)
    return null;
  const rectFor = (s) => s === "bottom" ? rects[rects.length - 1] : rects[0];
  const boundary = getBoundary(reference, options);
  if (!boundary || isOutsideBoundary(rects, boundary))
    return null;
  const floatingRect = getLayoutSize(floating);
  const limits = {
    x: { size: floatingRect.width, start: boundary.x, end: boundary.right },
    y: { size: floatingRect.height, start: boundary.y, end: boundary.bottom }
  };
  const place = (nextSide, nextAlign) => computeCoords(rectFor(nextSide), floatingRect, nextSide, nextAlign, rtl, distance);
  const overflowAt = (position, axis) => {
    const { size, start, end } = limits[axis];
    return overflowOn(position, size, start + shiftPadding, end - shiftPadding);
  };
  const shiftedOverflowAt = (position, axis) => {
    const { size, start, end } = limits[axis];
    return overflowAt(shift ? clampToBoundary(position, size, start, end, shiftPadding) : position, axis);
  };
  let coords = place(side, align);
  const overflowFor = (nextSide, at) => {
    const cross = crossAxisFor(nextSide);
    const main = cross === "x" ? "y" : "x";
    const mainOverflow = overflowAt(at[main], main);
    return { main: mainOverflow, total: mainOverflow + shiftedOverflowAt(at[cross], cross) };
  };
  if (flip) {
    let best = overflowFor(side, coords);
    const consider = (nextSide) => {
      const next = place(nextSide, align);
      const overflow = overflowFor(nextSide, next);
      if (overflow.total < best.total - OVERFLOW_EPSILON) {
        side = nextSide;
        coords = next;
        best = overflow;
      }
    };
    if (best.main > 0)
      consider(OPPOSITE[side]);
    if (crossAxis === "y" && best.main > 0) {
      consider("top");
      consider("bottom");
    }
    crossAxis = crossAxisFor(side);
  }
  if (crossAxis === "x" && shift && align) {
    const overflow = overflowAt(coords.x, "x");
    if (overflow > 0) {
      const nextAlign = align === "end" ? "start" : "end";
      const candidate = place(side, nextAlign);
      if (overflowAt(candidate.x, "x") < overflow - OVERFLOW_EPSILON) {
        align = nextAlign;
        coords = candidate;
      }
    }
  }
  if (shift) {
    const { size, start, end } = limits[crossAxis];
    coords[crossAxis] = clampToBoundary(coords[crossAxis], size, start, end, shiftPadding);
  }
  const resolvedRect = rectFor(side);
  const arrowX = arrowPercent(resolvedRect.x + resolvedRect.width / 2, coords.x, floatingRect.width);
  const arrowY = arrowPercent(resolvedRect.y + resolvedRect.height / 2, coords.y, floatingRect.height);
  const availableHeight = `${getAvailableHeight(resolvedRect, side, boundary, distance, shiftPadding)}px`;
  const { style } = floating;
  const roomChanged = style.getPropertyValue("--available-height") !== availableHeight;
  const win = coordinateSpace === "document" ? reference.ownerDocument.defaultView : null;
  const originX = win ? win.scrollX : 0;
  const originY = win ? win.scrollY : 0;
  style.left = `${coords.x + originX}px`;
  style.top = `${coords.y + originY}px`;
  style.setProperty("--arrow-x", `${arrowX}%`);
  style.setProperty("--arrow-y", `${arrowY}%`);
  style.setProperty("--available-height", availableHeight);
  const resolved = align ? `${side}-${align}` : side;
  floating.dataset.placement = resolved;
  return {
    width: floatingRect.width,
    height: floatingRect.height,
    roomChanged,
    placement: resolved
  };
}
function reposition(reference, floating, options = {}) {
  const measured = positionOnce(reference, floating, options);
  if (!measured)
    return false;
  if (measured.roomChanged) {
    if (!sameSize(getLayoutSize(floating), measured)) {
      positionOnce(reference, floating, {
        ...options,
        placement: measured.placement,
        flip: false
      });
    }
  }
  return true;
}
function repositionAt(x, y, floating, options = {}) {
  const doc = floating.ownerDocument;
  const win = doc.defaultView;
  const reference = {
    ownerDocument: doc,
    get dir() {
      const docEl = doc.documentElement;
      return win && docEl ? win.getComputedStyle(docEl).direction : "";
    },
    getClientRects: () => win ? [new win.DOMRect(x, y, 0, 0)] : []
  };
  return reposition(reference, floating, options);
}

// src/utils/popover.js
function supportsPopover() {
  return "popover" in HTMLElement.prototype && typeof HTMLElement.prototype.showPopover === "function" && typeof HTMLElement.prototype.hidePopover === "function";
}
function closePopover(surface) {
  try {
    surface?.hidePopover();
  } catch {}
}

// src/utils/positionPopover.js
var GRIDS = new WeakMap;
var PENDING = new WeakMap;
var OPEN = new WeakMap;
var FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]:not([aria-disabled="true"])';
function anchorPopover(panel, anchor, { focus = false, placement } = {}) {
  PENDING.set(panel, { anchor, focus, placement });
  const current = OPEN.get(panel);
  if (!current || !isOpen(panel)) {
    return false;
  }
  open(current.grid, panel, current.config);
  return true;
}
function isOpen(panel) {
  try {
    return panel.matches(":popover-open");
  } catch {
    return false;
  }
}
function owns(grid, element) {
  for (let node = element.parentElement;node; node = node.parentElement) {
    if (GRIDS.has(node)) {
      return node === grid;
    }
  }
  return false;
}
function invokers(grid, panel) {
  return [...grid.querySelectorAll(`[popovertarget="${panel.id}"]`)].filter((invoker) => owns(grid, invoker));
}
function releasePopovers(grid) {
  const state = GRIDS.get(grid);
  for (const panel of state?.open ?? []) {
    if (!panel.isConnected) {
      OPEN.get(panel)?.stop?.();
      OPEN.delete(panel);
      PENDING.delete(panel);
      state?.open.delete(panel);
    }
  }
}
function attachPopoverPositioning(grid, options) {
  let state = GRIDS.get(grid);
  if (!state) {
    const created = { configs: new Map, open: new Set };
    state = created;
    GRIDS.set(grid, created);
    grid.addEventListener("click", (event) => {
      const trigger = event.target instanceof Element ? event.target.closest("[popovertarget]") : null;
      const panel = trigger && grid.ownerDocument.getElementById(trigger.getAttribute("popovertarget") ?? "");
      if (trigger && panel && owns(grid, trigger) && owns(grid, panel)) {
        PENDING.set(panel, {
          anchor: trigger,
          focus: event.detail === 0
        });
      }
    });
    grid.addEventListener("toggle", (event) => {
      const panel = event.target;
      if (!(panel instanceof HTMLElement) || !owns(grid, panel)) {
        return;
      }
      for (const [selector, config] of created.configs) {
        if (panel.matches(selector)) {
          onToggle(grid, panel, event, config);
          return;
        }
      }
    }, true);
  }
  state.configs.set(options.selector, options);
}
function onToggle(grid, panel, event, config) {
  if (event.newState === "open") {
    open(grid, panel, config);
    return;
  }
  PENDING.delete(panel);
  const previous = OPEN.get(panel);
  OPEN.delete(panel);
  GRIDS.get(grid)?.open.delete(panel);
  previous?.stop?.();
  if (previous?.anchor instanceof HTMLElement) {
    release(grid, panel, previous.anchor);
  }
}
function open(grid, panel, config) {
  const pending = PENDING.get(panel);
  PENDING.delete(panel);
  const previous = OPEN.get(panel);
  OPEN.delete(panel);
  GRIDS.get(grid)?.open.delete(panel);
  previous?.stop?.();
  if (!panel.isConnected) {
    if (previous?.anchor instanceof HTMLElement) {
      expand(panel, previous.anchor, false);
    }
    return;
  }
  const opening = pending ?? { anchor: null, focus: false };
  const anchor = opening.anchor ?? invokers(grid, panel)[0] ?? null;
  if (previous?.anchor instanceof HTMLElement && previous.anchor !== anchor) {
    expand(panel, previous.anchor, false);
  }
  panel.style.removeProperty("--available-height");
  let stop = null;
  if (anchor instanceof HTMLElement) {
    expand(panel, anchor, true);
    const placement = opening.placement ?? config.placement;
    const update = () => {
      if (!panel.isConnected) {
        OPEN.get(panel)?.stop?.();
        return false;
      }
      if (!anchor.isConnected) {
        closePopover(panel);
        return false;
      }
      if (config.matchWidth) {
        panel.style.inlineSize = `${anchor.getBoundingClientRect().width}px`;
      }
      reposition(anchor, panel, { placement, distance: config.distance ?? 0 });
      return true;
    };
    update();
    stop = autoUpdate(anchor, panel, update);
  } else if (anchor) {
    repositionAt(anchor.x, anchor.y, panel, {
      placement: opening.placement ?? "bottom-start",
      shiftPadding: 0
    });
  }
  OPEN.set(panel, { anchor, stop, grid, config });
  GRIDS.get(grid)?.open.add(panel);
  if (opening.focus) {
    panel.querySelector(FOCUSABLE)?.focus();
  }
}
function release(grid, panel, anchor) {
  expand(panel, anchor, false);
  const doc = panel.ownerDocument;
  const active = doc.activeElement;
  if (active && active !== doc.body && !panel.contains(active)) {
    return;
  }
  const fallback = anchor.isConnected ? [] : invokers(grid, panel);
  (anchor.isConnected ? anchor : fallback.length === 1 ? fallback[0] : null)?.focus();
}
function expand(panel, anchor, expanded) {
  if (anchor.hasAttribute("aria-expanded") && anchor.getAttribute("popovertarget") === panel.id) {
    anchor.setAttribute("aria-expanded", String(expanded));
  }
}

// src/utils/randstr.js
function randstr(prefix) {
  return Math.random().toString(36).replace("0.", prefix || "");
}

// src/utils/multiSelectFilter.js
function checkboxes(root) {
  return root.querySelectorAll(".dg-multiselect-panel input[data-value]");
}
function summarize(labels) {
  if (labels.length <= 2) {
    return labels.join(", ");
  }
  return `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
}
function updateMultiSelectSummary(root) {
  const summary = root.querySelector(".dg-multiselect-summary");
  if (!summary) {
    return;
  }
  const labels = [];
  for (const box of checkboxes(root)) {
    if (box.checked) {
      const label = box.closest("label");
      labels.push(label ? label.textContent.trim() : `${box.dataset.value}`);
    }
  }
  summary.textContent = labels.length ? summarize(labels) : `${root.dataset.emptyText ?? ""}`;
  summary.classList.toggle("dg-multiselect-empty", labels.length === 0);
}
function createMultiSelect(grid, column, options, relatedTh) {
  const doc = relatedTh.ownerDocument;
  const root = doc.createElement("div");
  root.className = "dg-multiselect dg-filter-control dg-skin";
  root.id = randstr("dg-filter-");
  root.dataset.name = column.field ?? "";
  root.dataset.filterMode = "multi";
  root.dataset.emptyText = column.firstFilterOption?.text ?? column.filterPlaceholder ?? "";
  const trigger = doc.createElement("button");
  trigger.type = "button";
  trigger.className = "dg-multiselect-trigger dg-skin";
  const panelId = randstr("dg-multiselect-");
  trigger.setAttribute("popovertarget", panelId);
  trigger.setAttribute("aria-controls", panelId);
  const headerId = relatedTh.getAttribute("id");
  if (headerId) {
    trigger.setAttribute("aria-labelledby", headerId);
  }
  const summary = doc.createElement("span");
  summary.className = "dg-multiselect-summary";
  trigger.appendChild(summary);
  const panel = doc.createElement("ul");
  panel.className = "dg-menu dg-multiselect-panel";
  panel.id = panelId;
  panel.popover = "auto";
  for (const option of options) {
    if (`${option.value}` === "") {
      continue;
    }
    const li = doc.createElement("li");
    const label = doc.createElement("label");
    const checkbox = doc.createElement("input");
    checkbox.type = "checkbox";
    checkbox.dataset.value = `${option.value}`;
    styleControl(grid, checkbox, "check");
    label.appendChild(checkbox);
    label.appendChild(doc.createTextNode(`${option.text}`));
    li.appendChild(label);
    panel.appendChild(li);
  }
  root.appendChild(trigger);
  root.appendChild(panel);
  updateMultiSelectSummary(root);
  attachPopoverPositioning(grid, {
    selector: ".dg-multiselect-panel",
    placement: "bottom-start",
    matchWidth: true
  });
  return root;
}
function readMultiSelect(root) {
  const values = [];
  for (const box of checkboxes(root)) {
    if (box.checked) {
      values.push(`${box.dataset.value}`);
    }
  }
  return values;
}
function setMultiSelectValues(root, values) {
  const selected = (values ?? []).map((v) => `${v}`);
  for (const box of checkboxes(root)) {
    box.checked = selected.includes(`${box.dataset.value}`);
  }
  updateMultiSelectSummary(root);
}
function clearMultiSelect(root) {
  for (const box of checkboxes(root)) {
    box.checked = false;
  }
  updateMultiSelectSummary(root);
}

// src/utils/spanningRow.js
function createSpanningRow(grid, { id, className } = {}) {
  const row = document.createElement("tr");
  if (id) {
    row.id = id;
  }
  if (className) {
    row.className = className;
  }
  const cell = document.createElement("td");
  cell.dataset.dgSpanColumns = "";
  cell.colSpan = Math.max(1, grid.columnsLength(true));
  row.appendChild(cell);
  return { row, cell };
}

// src/utils/stableElementId.js
var generatedIds = new WeakMap;
function markGeneratedId(element, id) {
  generatedIds.set(element, id);
}
function hasStableId(element) {
  const id = element.getAttribute("id") ?? "";
  return Boolean(id && generatedIds.get(element) !== id);
}

// src/utils/transformValue.js
var transforms = {
  uppercase: (value) => String(value).toUpperCase(),
  lowercase: (value) => String(value).toLowerCase(),
  array: (value) => Array.isArray(value) ? value.join(", ") : value
};
function transformValue(value, transform, ctx) {
  if (typeof transform === "function") {
    return transform(value, ctx);
  }
  if (typeof transform === "string" && transforms[transform]) {
    return transforms[transform](value, ctx);
  }
  return value;
}

// src/data-grid.js
var defaultControlClasses = { button: "", action: "", input: "", select: "", check: "", radio: "" };
var plugins = {};
var textInputState = new WeakMap;
var labels = { ...DEFAULT_LABELS };
var LABEL_PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
var CORE_EVENTS = [
  "click",
  "change",
  "input",
  "keydown",
  "mouseover",
  "compositionstart",
  "compositionend",
  "columnResized",
  "columnReordered",
  "columnVisibility"
];
function formatLabel(template, values) {
  return template.replace(LABEL_PLACEHOLDER_PATTERN, (_, key) => String(values[key] ?? ""));
}
function normalizeRowAttribute(column) {
  if (!column.attr) {
    return;
  }
  const attr = sanitizeRowAttribute(column.attr);
  if (!attr) {
    console.error("Refused column attr", column.attr, "must be a non-event-handler string");
  }
  column.attr = attr;
}
function isSummaryColumn(column) {
  return Boolean(!column.virtual && !column.attr && column.field && (column.summary === "sum" || column.summary === "avg"));
}
var DEFAULT_OPTIONS = {
  controlClasses: null,
  id: null,
  src: "",
  params: {},
  loading: "eager",
  debug: false,
  sortable: false,
  filterable: false,
  menu: false,
  reorder: false,
  dir: "ltr",
  density: "default",
  pageSizes: [10, 25, 50, 100, 250],
  showPageSize: true,
  showPageInput: true,
  columns: [],
  actions: [],
  rowActions: false,
  collapseActions: false,
  selectable: false,
  selectVisibleOnly: true,
  selectMatching: false,
  singleSelect: false,
  rowClick: "action",
  rowKey: "id",
  rowLabel: null,
  bulkActions: [],
  bulkActionsDisplay: "floating",
  resizable: false,
  autosize: false,
  enterMovesDown: false,
  wrap: false,
  snapColumns: false,
  autoheight: true,
  autohidePager: false,
  pager: "pages",
  responsive: false,
  responsiveToggle: true,
  responsiveStartOpen: false,
  rowDetails: null,
  rowDetailsAvailable: null,
  rowDetailsStartOpen: false,
  detailsDisplay: "inline",
  filterDelay: 300,
  filterDisplay: "row",
  searchable: false,
  searchPlaceholder: null,
  searchDelay: 300,
  minSearchLength: 0,
  saveState: false,
  errorMessage: "",
  noData: "",
  caption: "",
  initialQuery: null,
  initialResult: null,
  dataSource: null
};
var OPTION_ATTRIBUTES = {
  src: { type: "string" },
  loading: { parse: (value) => parseEnumAttribute(value, ["eager", "lazy"], "eager") },
  sortable: { type: "boolean" },
  filterable: { type: "boolean" },
  "filter-delay": { option: "filterDelay", type: "integer" },
  "filter-display": {
    option: "filterDisplay",
    parse: (value) => parseEnumAttribute(value, ["row", "menu"], "row")
  },
  searchable: { type: "boolean" },
  "search-placeholder": { option: "searchPlaceholder", type: "string" },
  "search-delay": { option: "searchDelay", type: "integer" },
  "min-search-length": { option: "minSearchLength", type: "integer" },
  responsive: { type: "boolean" },
  "responsive-toggle": { option: "responsiveToggle", type: "boolean" },
  "responsive-start-open": { option: "responsiveStartOpen", type: "boolean" },
  "row-details-start-open": { option: "rowDetailsStartOpen", type: "boolean" },
  "details-display": {
    option: "detailsDisplay",
    parse: (value) => parseEnumAttribute(value, ["inline", "dialog"], "inline")
  },
  selectable: { type: "boolean" },
  "single-select": { option: "singleSelect", type: "boolean" },
  "select-visible-only": { option: "selectVisibleOnly", type: "boolean" },
  "select-matching": { option: "selectMatching", type: "boolean" },
  "row-click": {
    option: "rowClick",
    parse: (value) => parseEnumAttribute(value, ["action", "select", "none"], "action")
  },
  "row-key": { option: "rowKey", type: "string" },
  "row-label": { option: "rowLabel", type: "string" },
  "collapse-actions": { option: "collapseActions", type: "boolean" },
  "save-state": { option: "saveState", type: "boolean" },
  "no-data": { option: "noData", type: "string" },
  "error-message": { option: "errorMessage", type: "string" },
  "page-sizes": { option: "pageSizes", parse: parseIntegerListAttribute },
  "row-actions": { option: "rowActions", type: "boolean" },
  reorder: { type: "boolean" },
  menu: { type: "boolean" },
  wrap: { type: "boolean" },
  "snap-columns": { option: "snapColumns", type: "boolean" },
  autosize: { type: "boolean" },
  "enter-moves-down": { option: "enterMovesDown", type: "boolean" },
  resizable: { type: "boolean" },
  autoheight: { type: "boolean" },
  "autohide-pager": { option: "autohidePager", type: "boolean" },
  pager: { parse: (value) => parseEnumAttribute(value, ["pages", "more"], "pages") },
  "bulk-actions-display": {
    option: "bulkActionsDisplay",
    parse: (value) => parseEnumAttribute(value, ["floating", "inline"], "floating")
  },
  "show-page-size": { option: "showPageSize", type: "boolean" },
  "show-page-input": { option: "showPageInput", type: "boolean" },
  debug: { type: "boolean" },
  dir: { type: "string" },
  density: { parse: (value) => parseEnumAttribute(value, ["compact", "default", "comfortable"], "default") }
};
var INITIAL_ATTRIBUTES = {
  page: { type: "integer" },
  "page-size": { type: "integer" }
};
var INITIAL_ONLY_ATTRIBUTES = new Set(["loading", "details-display", "bulk-actions-display"]);
function createDefaultOptions() {
  return {
    ...DEFAULT_OPTIONS,
    params: { ...DEFAULT_OPTIONS.params },
    pageSizes: [...DEFAULT_OPTIONS.pageSizes],
    columns: [],
    actions: [],
    bulkActions: []
  };
}
function parseBooleanOption(value) {
  return value !== "false";
}
function parseNumberAttribute(value, type) {
  if (value.trim() === "") {
    return;
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return;
  }
  return type === "integer" && !Number.isInteger(number) ? undefined : number;
}
function parseOptionAttribute(name, value) {
  const config = OPTION_ATTRIBUTES[name];
  if (!config || value === null) {
    return null;
  }
  const option = config.option ?? camelize(name);
  let parsed;
  if (config.parse) {
    parsed = config.parse(value);
  } else {
    switch (config.type) {
      case "boolean":
        parsed = parseBooleanOption(value);
        break;
      case "integer":
      case "number":
        parsed = parseNumberAttribute(value, config.type);
        break;
      default:
        parsed = value;
    }
  }
  return parsed === undefined ? null : { option, value: parsed };
}
function normalizeSelectionOptions(options) {
  if (options.singleSelect) {
    options.selectable = true;
  }
}

class DataGrid extends base_element_default {
  #instanceLabels;
  #optionDefaults;
  #filterSelector;
  #filterPanel;
  #chipsSignature;
  #excludedRowElementSelector;
  #plugins;
  #initialQuery;
  #query;
  #loadedPage;
  #hasMore;
  #selection;
  #requestSeq;
  #controller;
  #initialResult;
  #seeded;
  #cycle;
  #columns;
  #cellTemplates;
  #warnedTemplates;
  #warnedUnmatchedTemplates;
  #warnedDuplicateTemplates;
  #loadObserver;
  #lazyPending;
  #scrollObserver;
  #renderedCount;
  #frozenFrame;
  constructor(options = {}) {
    super(options);
    if (this.options.controlClasses != null) {
      this.options.controlClasses = normalizeControlClasses(this.options.controlClasses);
    }
    this.#optionDefaults = createDefaultOptions();
    this.#filterSelector = "[id^=dg-filter]";
    this.#filterPanel = null;
    this.#chipsSignature = "";
    this.#excludedRowElementSelector = "a,button,input,select,textarea,[contenteditable]:not([contenteditable='false']),[data-row-click-ignore]";
    this.#plugins = this.#initPlugins();
    this.#initialQuery = normalizeQuery(this.options.initialQuery);
    this.#query = this.#normalizeRuntimeQuery(this.#initialQuery);
    this.#selection = { mode: "explicit", ids: new Set, except: new Set };
    this.#requestSeq = 0;
    this.#loadedPage = 0;
    this.#hasMore = true;
    this.#controller = null;
    this.initialResult = Object.getOwnPropertyDescriptor(this, "initialResult")?.value ?? null;
    this.#initialResult = null;
    this.#seeded = false;
    this.#cycle = 0;
    this.rows = [];
    this.total = 0;
    this.meta = {};
    this.pages = 0;
    this.loading = false;
    this.error = null;
    this.#columns = [];
    this.#cellTemplates = new Map;
    this.#warnedTemplates = new WeakSet;
    this.#warnedUnmatchedTemplates = new Set;
    this.#warnedDuplicateTemplates = new Set;
    this.dataSource = null;
    this.table = null;
    this.scrollEl = document.createElement("div");
    this.btnFirst = null;
    this.btnPrev = null;
    this.btnNext = null;
    this.btnLast = null;
    this.btnMore = null;
    this.selectPerPage = null;
    this.inputPage = null;
    this.searchInput = null;
    this.headerRow = null;
    this.#loadObserver = null;
    this.#scrollObserver = null;
    this.#lazyPending = false;
    this.#renderedCount = null;
    this.#frozenFrame = null;
    if (Object.hasOwn(this, "controlClasses")) {
      const value = this.controlClasses;
      Reflect.deleteProperty(this, "controlClasses");
      this.controlClasses = value;
    }
  }
  _ready() {
    this.fireEvents = false;
    if (!this.hasAttribute("id")) {
      const id = this.options.id ?? randstr("el-");
      this.setAttribute("id", id);
      if (!this.options.id) {
        markGeneratedId(this, id);
      }
    }
    normalizeSelectionOptions(this.options);
  }
  #initPlugins() {
    const instances = {};
    for (const [pluginName, pluginClass] of Object.entries(plugins)) {
      instances[pluginName] = new pluginClass(this);
    }
    return instances;
  }
  get controlClasses() {
    return { ...defaultControlClasses, ...normalizeControlClasses(this.options.controlClasses ?? null) };
  }
  set controlClasses(value) {
    this.options.controlClasses = value == null ? null : normalizeControlClasses(value);
    refreshControlClasses(this);
  }
  static setDefaultControlClasses(partial) {
    Object.assign(defaultControlClasses, normalizeControlClasses(partial));
    for (const grid of document.querySelectorAll("data-grid")) {
      if (grid instanceof DataGrid)
        refreshControlClasses(grid);
    }
  }
  static getDefaultControlClasses() {
    return { ...defaultControlClasses };
  }
  static template() {
    return `
<div class="dg-frame">
<table data-dg-generated-table>
    <thead>
        <tr class="dg-head-columns"><th><!-- keep for getTextWidth --></th></tr>
        <tr class="dg-head-filters"></tr>
    </thead>
    <tbody data-empty-message=""></tbody>
</table>
<div class="dg-footer" hidden>
    <div class="dg-footer-controls">
    <div class="dg-page-nav">
      <span class="dg-select-field">
        <span class="dg-page-range"></span>
        <select class="dg-select-per-page"></select>
      </span>
    </div>
    <div class="dg-pagination" role="group">
      <button type="button" class="dg-btn-first dg-rotate" disabled>
        <i class="dg-skip-icon"></i>
      </button>
      <button type="button" class="dg-btn-prev dg-rotate" disabled>
        <i class="dg-nav-icon"></i>
      </button>
      <input type="number" class="dg-input-page" min="1" step="1" value="1">
      <button type="button" class="dg-btn-next" disabled>
        <i class="dg-nav-icon"></i>
      </button>
      <button type="button" class="dg-btn-last" disabled>
        <i class="dg-skip-icon"></i>
      </button>
    </div>
    </div>
    <div class="dg-meta"></div>
    <button type="button" class="dg-load-more" hidden></button>
</div>
</div>
<div class="dg-status" role="status" aria-atomic="true"></div>
`;
  }
  get labels() {
    return this.#instanceLabels ? { ...labels, ...this.#instanceLabels } : labels;
  }
  #readInstanceLabels() {
    if (this.#instanceLabels !== undefined) {
      return;
    }
    this.#instanceLabels = null;
    const script = this.querySelector(':scope > script[type="application/json"][data-labels]');
    if (!script) {
      return;
    }
    try {
      const value = JSON.parse(script.textContent || "");
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Expected a labels object");
      }
      const entries = Object.entries(value).filter(([key]) => Object.hasOwn(labels, key));
      if (entries.some(([, text]) => typeof text !== "string")) {
        console.warn("data-grid: data-labels values must be strings; invalid values ignored");
      }
      this.#instanceLabels = Object.fromEntries(entries.filter(([, text]) => typeof text === "string"));
    } catch {
      console.warn("data-grid: data-labels must contain a JSON object; using shared labels");
    }
  }
  static getLabels() {
    return labels;
  }
  static setLabels(v) {
    labels = { ...labels, ...v };
  }
  static async loadLabels(url) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Unable to load labels: ${response.status}`);
    }
    const nextLabels = await response.json();
    DataGrid.setLabels(nextLabels);
    return nextLabels;
  }
  formatLabel(template, values) {
    return formatLabel(template, values);
  }
  get noData() {
    if (this.options.noData) {
      return this.options.noData;
    }
    if (this.#query.search) {
      return this.formatLabel(this.labels.noResults, { query: this.#query.search });
    }
    return this.labels.noData;
  }
  #setNoData(tbody) {
    if (!this.hasDataError && tbody.getAttribute("data-empty-message") !== this.noData) {
      tbody.setAttribute("data-empty-message", this.noData);
    }
  }
  #updateStatus(text) {
    const status = this.querySelector(".dg-status");
    if (status) {
      status.textContent = text;
    }
  }
  updateLabels() {
    if (this.selectPerPage) {
      this.selectPerPage.setAttribute("aria-label", this.labels.itemsPerPage);
    }
    if (this.inputPage) {
      this.inputPage.setAttribute("aria-label", this.labels.gotoPage);
    }
    if (this.searchInput) {
      this.searchInput.setAttribute("aria-label", this.labels.search);
      this.searchInput.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
    }
    for (const control of this.#filterControls()) {
      if (control instanceof HTMLInputElement && control.dataset.placeholderKind === "generic") {
        control.setAttribute("placeholder", this.labels.filterColumn);
      }
    }
    const buttonLabels = [
      [this.btnFirst, this.labels.gotoFirstPage],
      [this.btnPrev, this.labels.gotoPrevPage],
      [this.btnNext, this.labels.gotoNextPage],
      [this.btnLast, this.labels.gotoLastPage]
    ];
    for (const [button, label] of buttonLabels) {
      if (!button) {
        continue;
      }
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    }
    if (this.tbody) {
      this.#setNoData(this.tbody);
    }
    this.updateMetaLabel();
    this.updatePageStatus();
    this.#updateMoreButton();
    if (this.loading) {
      this.#updateStatus(this.labels.loading);
    } else if (this.hasDataError) {
      this.#updateStatus(this.tbody?.getAttribute("data-empty-message") || this.labels.networkError);
    } else if (this.options.pager === "more") {
      this.#updateStatus(this.#moreStatusText());
    } else {
      this.#updateStatus(this.rows.length ? this.formatLabel(this.labels.resultCount, { count: this.total ?? 0 }) : this.noData);
    }
    this.#chipsSignature = "";
    this.#renderFilterChrome();
    this.runPlugins("updateLabels");
  }
  #moreStatusText() {
    return this.rows.length ? this.#loadedCountText() : this.noData;
  }
  #loadedCountText() {
    return this.total == null ? this.formatLabel(this.labels.loadedCountUnknown, { count: this.rows.length }) : this.formatLabel(this.labels.loadedCount, { count: this.rows.length, total: this.total });
  }
  updateMetaLabel() {
    const meta = this.querySelector(".dg-meta");
    if (!meta) {
      return;
    }
    if (this.options.pager === "more") {
      meta.textContent = this.#loadedCountText();
      return;
    }
    const total = this.total ?? 0;
    const page = Math.min(this.#query.page || 1, this.totalPages());
    const high = Math.min(page * this.#query.pageSize, total);
    const low = total ? (page - 1) * this.#query.pageSize + 1 : 0;
    const text = this.formatLabel(this.labels.pageRange, { from: low, to: high, total });
    meta.textContent = this.options.showPageSize ? "" : text;
    const range = this.querySelector(".dg-page-range");
    if (range) {
      range.textContent = text;
    }
  }
  updatePageStatus() {
    const pagination = this.querySelector(".dg-pagination");
    if (!pagination) {
      return;
    }
    const page = this.#query.page || 1;
    const pages = Math.max(page, this.totalPages());
    pagination.setAttribute("aria-label", this.formatLabel(this.labels.pageStatus, { page, pages }));
  }
  get defaultColumn() {
    return {
      field: "",
      title: "",
      width: 0,
      class: "",
      attr: "",
      hidden: false,
      editable: false,
      responsive: 1,
      responsiveHidden: false,
      frozen: null,
      transform: null,
      format: null,
      align: null,
      filterType: null,
      filterPlaceholder: null,
      firstFilterOption: { value: "", text: "" },
      filterMultiple: false
    };
  }
  get defaultOptions() {
    return createDefaultOptions();
  }
  static get defaultOptions() {
    return createDefaultOptions();
  }
  get isInit() {
    return this.classList.contains("dg-initialized");
  }
  get hasDataError() {
    return Boolean(this.error);
  }
  get query() {
    return normalizeQuery(this.#query);
  }
  get page() {
    return this.#query.page;
  }
  static registerPlugins(list) {
    plugins = { ...plugins, ...list };
  }
  static unregisterPlugins(plugin = null) {
    if (plugin === null) {
      plugins = {};
    } else {
      delete plugins[plugin];
    }
  }
  static registeredPlugins() {
    return { ...plugins };
  }
  runPlugins(hook, ...args) {
    for (const plugin of Object.values(this.#plugins)) {
      const fn = plugin[hook];
      if (typeof fn === "function") {
        fn.call(plugin, ...args);
      }
    }
  }
  buildColumns() {
    const columns = this.convertColumns(this.options.columns);
    this.runPlugins("extendColumns", columns);
    for (const column of columns) {
      normalizeRowAttribute(column);
    }
    return orderColumns(columns);
  }
  getColumns() {
    return this.#columns;
  }
  #ensureColumnProjection() {
    if (!this.#columns.length) {
      this.#columns = this.buildColumns();
    }
    return this.#columns;
  }
  getPlugin(name) {
    return this.#plugins[name];
  }
  convertColumns(columns) {
    const cols = [];
    if (typeof columns === "object" && !Array.isArray(columns)) {
      for (const key of Object.keys(columns)) {
        const col = Object.assign({}, this.defaultColumn);
        col.title = columns[key];
        col.field = key;
        cols.push(col);
      }
    } else {
      for (const item of columns) {
        let col = Object.assign({}, this.defaultColumn);
        if (typeof item === "string") {
          col.title = item;
          col.field = item;
        } else if (typeof item === "object") {
          col = Object.assign(col, item);
          normalizeRowAttribute(col);
          if (!col.field && !col.id) {
            console.error("Invalid column definition", item);
          }
          if (!col.title) {
            col.title = col.field;
          }
        } else {
          console.error("Column definition must be a string or an object");
        }
        cols.push(col);
      }
    }
    return cols;
  }
  static get observedAttributes() {
    return Object.keys(OPTION_ATTRIBUTES);
  }
  attributeChanged(name, value, oldValue) {
    const config = OPTION_ATTRIBUTES[name];
    if (!config) {
      return;
    }
    if (INITIAL_ONLY_ATTRIBUTES.has(name) && (this.setup || this.rendered)) {
      if (this.options.debug) {
        console.warn(`${name} can only be configured before connection`);
      }
      return;
    }
    const option = config.option ?? camelize(name);
    const options = this.options;
    if (value === null) {
      options[option] = this.#optionDefaults[option];
    } else {
      const resolved = parseOptionAttribute(name, value);
      if (!resolved) {
        return;
      }
      options[resolved.option] = resolved.value;
    }
    if (this.fireEvents) {
      this.#optionChanged(name);
    } else if (name === "src" && this.dataSource) {
      this.srcChanged();
    }
  }
  get thead() {
    return this.table?.tHead;
  }
  get tbody() {
    return this.table?.tBodies[0];
  }
  get footerEl() {
    return this.querySelector(".dg-footer");
  }
  setupDataSource() {
    const source = this.options.dataSource;
    if (Array.isArray(source)) {
      this.dataSource = new ArrayDataSource(source);
    } else if (source) {
      this.dataSource = source;
    } else if (this.options.src) {
      this.dataSource = new FetchDataSource(this.options.src, { params: this.options.params });
    } else {
      this.dataSource = new ArrayDataSource([]);
    }
  }
  setupInitialState() {
    if (this.#seeded) {
      return;
    }
    this.#seeded = true;
    this.#initialResult = this.options.initialResult || this.initialResult || null;
    if (!this.options.initialQuery) {
      this.#seedQueryAttributes();
    }
    this.#query = this.#normalizeRuntimeQuery(this.#query);
  }
  #applyStateBlock() {
    const state = readStateBlock(this);
    if (!state) {
      return;
    }
    if (this.options.initialQuery || this.options.initialResult || this.initialResult) {
      console.warn("data-grid: data-state ignored; initialQuery/initialResult are set in JavaScript");
      return;
    }
    if (state.initialQuery) {
      this.options.initialQuery = state.initialQuery;
      this.#initialQuery = normalizeQuery(this.options.initialQuery);
      this.#query = this.#normalizeRuntimeQuery(this.#initialQuery);
    }
    if (state.initialResult) {
      this.options.initialResult = state.initialResult;
    }
  }
  #seedQueryAttributes() {
    if (this.hasAttribute("page-size")) {
      const pageSize = parseNumberAttribute(this.getAttribute("page-size") ?? "", INITIAL_ATTRIBUTES["page-size"].type);
      if (pageSize) {
        this.#query.pageSize = pageSize;
        this.#initialQuery.pageSize = pageSize;
      }
    }
    if (this.hasAttribute("page")) {
      const page = parseNumberAttribute(this.getAttribute("page") ?? "", INITIAL_ATTRIBUTES.page.type);
      if (page) {
        this.#query.page = page;
        this.#initialQuery.page = page;
      }
    }
  }
  #normalizeRuntimeQuery(query) {
    const next = normalizeQuery(query);
    if (this.options.pager === "more") {
      next.page = 1;
    }
    return next;
  }
  #assignQuery(query, projectSearch = false) {
    const previous = this.#query;
    this.#query = this.#normalizeRuntimeQuery(query);
    if (projectSearch) {
      this.#projectSearch();
    }
    if (JSON.stringify(this.#query) !== JSON.stringify(previous)) {
      if (previous?.pageSize !== this.#query.pageSize) {
        this.populatePageSizes();
      }
      this.#syncSortHeaders();
      this.#syncFilterControls(previous?.filters ?? {});
      this.#renderFilterChrome();
      dispatch(this, "querychange", { query: this.query });
    }
  }
  #projectSearch() {
    const input = this.searchInput;
    if (!input) {
      return;
    }
    textInputState.get(input)?.apply.cancel();
    const search = this.#query.search ?? "";
    if (input.value !== search) {
      input.value = search;
    }
  }
  #syncSortHeaders() {
    for (const th of this.headerRow?.children ?? []) {
      const direction = this.getColumnSortDirection(th.getAttribute("field") ?? "");
      if (direction) {
        th.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
        th.setAttribute("data-sort", direction);
      } else {
        th.removeAttribute("aria-sort");
        th.removeAttribute("data-sort");
      }
    }
  }
  #syncFilterControls(previous) {
    const filters = this.#query.filters ?? {};
    for (const input of this.#filterControls()) {
      const name = input.dataset.name;
      const next = JSON.stringify(filters[name]);
      if (next === JSON.stringify(previous[name]) || next === JSON.stringify(this.#readFilterControl(input))) {
        continue;
      }
      textInputState.get(input)?.apply.cancel();
      const state = filters[name];
      if (state) {
        this.#writeFilterControl(input, state);
      } else if (input.dataset.filterMode === "multi") {
        clearMultiSelect(input);
      } else {
        input.value = "";
      }
    }
  }
  #resetProgressiveState() {
    this.#loadedPage = 0;
    this.#hasMore = true;
  }
  #resolveHasMore(result, chunkLength) {
    if (chunkLength === 0) {
      return false;
    }
    if (typeof result?.hasMore === "boolean") {
      return result.hasMore;
    }
    if (this.total != null) {
      return this.rows.length < this.total;
    }
    return chunkLength === this.#query.pageSize;
  }
  setQuery(patch) {
    const next = normalizeQuery(this.#query);
    const resetsPage = patch.search !== undefined || patch.filters !== undefined || patch.sort !== undefined || patch.pageSize !== undefined;
    const changesPopulation = patch.search !== undefined || patch.filters !== undefined;
    if (patch.pageSize !== undefined)
      next.pageSize = patch.pageSize;
    if (patch.search !== undefined)
      next.search = patch.search;
    if (patch.sort !== undefined)
      next.sort = patch.sort;
    if (patch.filters !== undefined)
      next.filters = patch.filters;
    if (resetsPage && patch.page === undefined)
      next.page = 1;
    if (patch.page !== undefined)
      next.page = patch.page;
    this.#assignQuery(next, patch.search !== undefined);
    if (changesPopulation) {
      this.#clearSelectionIfNeeded();
    }
    if (this.#lazyPending) {
      return Promise.resolve();
    }
    return this.refresh();
  }
  restoreQuery(query) {
    const previous = this.#query;
    this.#query = this.#normalizeRuntimeQuery(query);
    if (previous.pageSize !== this.#query.pageSize) {
      this.populatePageSizes();
    }
    this.#projectSearch();
  }
  resetQuery() {
    this.#assignQuery(this.#initialQuery, true);
    this.#clearSelectionIfNeeded();
    return this.refresh();
  }
  refresh() {
    return this.load();
  }
  async #fetchPage(query, controller) {
    const ds = this.dataSource;
    if (!ds) {
      throw new Error("No data source");
    }
    return ds.load(query, { signal: controller.signal });
  }
  load() {
    this.#initialResult = null;
    return this.#load(null);
  }
  #takeInitialResult() {
    const result = this.#initialResult;
    this.#initialResult = null;
    return result && sameQuery(this.#query, this.#initialQuery) ? result : null;
  }
  async #load(seed) {
    this.#resetProgressiveState();
    if (this.#lazyPending) {
      this.#lazyPending = false;
      this.#loadObserver?.disconnect();
      this.#loadObserver = null;
    }
    const requestId = ++this.#requestSeq;
    this.#controller?.abort();
    const controller = new AbortController;
    this.#controller = controller;
    this.loading = true;
    this.error = null;
    this.setAttribute("data-loading", "");
    this.removeAttribute("data-error");
    this.#updateStatus(this.labels.loading);
    this.#updateMoreButton();
    try {
      const result = seed ?? await this.#fetchPage(this.query, controller);
      if (requestId !== this.#requestSeq)
        return;
      const focusMore = document.activeElement === this.btnMore;
      if (this.applyResult(result)) {
        return this.refresh();
      }
      if (focusMore && this.btnMore?.hidden) {
        this.#focusLoadedRow(0);
      }
      this.#updateStatus(this.options.pager === "more" ? this.#moreStatusText() : this.rows.length ? this.formatLabel(this.labels.resultCount, { count: this.total ?? 0 }) : this.noData);
    } catch (err) {
      if (requestId !== this.#requestSeq)
        return;
      const e = err;
      if (e?.name === "AbortError" || controller.signal.aborted)
        return;
      this.#fail(e, true);
    } finally {
      if (requestId === this.#requestSeq) {
        this.loading = false;
        this.removeAttribute("data-loading");
        this.#updateMoreButton();
      }
    }
  }
  #fail(error, replaceBody = false) {
    const message = this.options.errorMessage || error?.message?.trim().replace(/\s*\r?\n\s*/g, " ") || this.labels.networkError;
    this.error = error;
    this.setAttribute("data-error", "");
    this.tbody?.setAttribute("data-empty-message", message);
    this.#updateStatus(message);
    if (replaceBody) {
      this.renderBody();
    }
    dispatch(this, "loadError", error);
  }
  async loadMore() {
    if (this.options.pager !== "more" || this.loading) {
      return;
    }
    if (!this.#hasMore) {
      return;
    }
    if (this.#loadedPage === 0) {
      return this.load();
    }
    const requestId = ++this.#requestSeq;
    this.#controller?.abort();
    const controller = new AbortController;
    this.#controller = controller;
    this.loading = true;
    this.error = null;
    this.setAttribute("data-loading", "");
    this.removeAttribute("data-error");
    this.#updateStatus(this.labels.loading);
    this.#updateMoreButton();
    try {
      const result = await this.#fetchPage({ ...this.query, page: this.#loadedPage + 1 }, controller);
      if (requestId !== this.#requestSeq || controller.signal.aborted)
        return;
      const focusMore = document.activeElement === this.btnMore;
      const firstNewRow = this.#appendResult(result);
      if (focusMore && this.btnMore?.hidden) {
        this.#focusLoadedRow(firstNewRow);
      }
      this.#updateStatus(this.#moreStatusText());
    } catch (err) {
      if (requestId !== this.#requestSeq)
        return;
      const e = err;
      if (e?.name === "AbortError" || controller.signal.aborted)
        return;
      this.#fail(e);
    } finally {
      if (requestId === this.#requestSeq) {
        this.loading = false;
        this.removeAttribute("data-loading");
        this.#updateMoreButton();
      }
    }
  }
  #focusLoadedRow(index) {
    const row = this.tbody?.querySelectorAll(":scope > tr.dg-data-row")[index];
    if (!row) {
      this.scrollEl.focus();
      return;
    }
    if (!row.hasAttribute("tabindex")) {
      row.tabIndex = -1;
      row.addEventListener("blur", () => row.removeAttribute("tabindex"), { once: true });
    }
    row.focus();
  }
  #appendResult(result) {
    const appended = Array.isArray(result?.rows) ? result.rows : [];
    const firstNewRow = this.rows.length;
    this.rows = [...this.rows, ...appended];
    this.total = result?.total === undefined ? this.total : normalizeTotal(result.total);
    this.meta = result?.meta || {};
    this.#loadedPage += 1;
    this.#hasMore = this.#resolveHasMore(result, appended.length);
    this.#appendRows(firstNewRow);
    return firstNewRow;
  }
  #appendRows(firstNewRow) {
    const tbody = this.tbody;
    if (!tbody || this.#renderedCount !== firstNewRow) {
      this.renderBody();
      return;
    }
    this.log("append rows");
    this.runPlugins("beforeRender");
    const fragment = document.createDocumentFragment();
    for (let rowIndex = firstNewRow;rowIndex < this.rows.length; rowIndex++) {
      fragment.appendChild(this.#renderDataRow(this.rows[rowIndex], rowIndex));
    }
    tbody.appendChild(fragment);
    this.#renderedCount = this.rows.length;
    this.#finishBodyRender(true);
  }
  #updateMoreButton() {
    const button = this.btnMore;
    if (!button) {
      return;
    }
    if (this.options.pager !== "more") {
      button.hidden = true;
      return;
    }
    button.hidden = !this.#hasMore;
    const busy = this.loading;
    if (busy) {
      button.setAttribute("aria-disabled", "true");
      button.setAttribute("aria-busy", "true");
    } else {
      button.removeAttribute("aria-disabled");
      button.removeAttribute("aria-busy");
    }
    button.textContent = busy ? this.labels.loading : this.labels.loadMore;
    button.setAttribute("aria-label", busy ? this.labels.loading : this.labels.loadMore);
  }
  applyResult(result) {
    this.#loadedPage = 1;
    this.rows = result.rows || [];
    this.total = normalizeTotal(result.total) ?? (this.options.pager === "more" ? null : this.rows.length);
    this.meta = result.meta || {};
    this.#hasMore = this.#resolveHasMore(result, this.rows.length);
    const inferredColumns = this.options.columns.length === 0 && this.rows.length > 0;
    if (inferredColumns) {
      const fields = Object.keys(this.rows[0]).filter((field) => field !== "$actions");
      this.options.columns = this.convertColumns(fields);
      this.#columns = [];
    } else {
      this.options.columns = this.convertColumns(this.options.columns);
    }
    const requestedPage = this.#query.page;
    this.pages = this.totalPages();
    if (requestedPage > this.pages) {
      this.#assignQuery({ ...this.#query, page: this.pages });
    }
    this.#syncPageInput();
    if ((this.total ?? 0) > 0 && requestedPage > this.pages) {
      return true;
    }
    if (inferredColumns) {
      this.renderTable();
    }
    this.renderBody();
    this.#renderFilterChips();
    return false;
  }
  #optionChanged(name) {
    switch (name) {
      case "src":
        this.srcChanged();
        break;
      case "sortable":
      case "filterable":
      case "filter-delay":
      case "filter-display":
      case "reorder":
      case "autosize":
      case "resizable":
      case "menu":
      case "autohide-pager":
        this.renderTable();
        break;
      case "row-click":
      case "row-label":
      case "no-data":
      case "error-message":
      case "wrap":
      case "autoheight":
      case "responsive-start-open":
      case "row-details-start-open":
        this.renderBody();
        break;
      case "responsive-toggle":
      case "collapse-actions":
      case "row-actions":
        this.renderTable();
        this.renderBody();
        break;
      case "searchable":
        this.renderSearch();
        break;
      case "search-placeholder":
        this.searchPlaceholderChanged();
        break;
      case "search-delay": {
        const input = this.searchInput;
        if (!input) {
          break;
        }
        const state = textInputState.get(input);
        state?.apply.cancel();
        textInputState.set(input, {
          composing: state?.composing ?? false,
          apply: debounce(() => this.commitSearch(), this.options.searchDelay)
        });
        break;
      }
      case "responsive":
        this.responsiveChanged();
        break;
      case "selectable":
        this.selectableChanged();
        break;
      case "single-select":
        this.singleSelectChanged();
        break;
      case "row-key":
        this.#clearSelectionIfNeeded();
        this.renderBody();
        break;
      case "save-state":
        this.runPlugins("saveStateChanged", this.options.saveState);
        break;
      case "page-sizes":
        this.populatePageSizes();
        break;
      case "pager":
        this.#assignQuery(this.#query);
        this.renderTable();
        return this.refresh();
      case "snap-columns":
        this.snapColumnsChanged();
        break;
      case "show-page-size":
        this.showPageSizeChanged();
        break;
      case "show-page-input":
        this.showPageInputChanged();
        break;
    }
  }
  srcChanged() {
    this.setupDataSource();
    this.#clearSelectionIfNeeded();
    return this.refresh();
  }
  showPageSizeChanged() {
    const hidden = !this.options.showPageSize;
    this.selectPerPage?.toggleAttribute("hidden", hidden);
    this.selectPerPage?.closest(".dg-select-field")?.toggleAttribute("hidden", hidden);
    this.selectPerPage?.closest(".dg-page-nav")?.toggleAttribute("hidden", hidden);
    this.updateMetaLabel();
  }
  showPageInputChanged() {
    this.inputPage?.toggleAttribute("hidden", !this.options.showPageInput);
  }
  responsiveChanged() {
    this.runPlugins("responsiveChanged", this.options.responsive);
    this.renderTable();
    this.renderBody();
  }
  snapColumnsChanged() {
    this.classList.toggle("dg-snap-columns", Boolean(this.options.snapColumns));
  }
  selectableChanged() {
    this.renderTable();
    this.renderBody();
  }
  #syncSelectionOptions() {
    normalizeSelectionOptions(this.options);
  }
  singleSelectChanged() {
    this.#syncSelectionOptions();
    if (this.options.singleSelect) {
      this.#clearSelectionIfNeeded();
    }
    this.selectableChanged();
  }
  searchPlaceholderChanged() {
    if (this.searchInput) {
      this.searchInput.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
    }
  }
  populatePageSizes() {
    if (!this.selectPerPage) {
      return;
    }
    while (this.selectPerPage.lastChild) {
      this.selectPerPage.removeChild(this.selectPerPage.lastChild);
    }
    const current = this.#query.pageSize;
    const sizes = [...this.options.pageSizes];
    if (!sizes.includes(current)) {
      const before = sizes.findIndex((value) => value > current);
      sizes.splice(before === -1 ? sizes.length : before, 0, current);
    }
    for (const v of sizes) {
      addSelectOption(this.selectPerPage, v, v, v === current);
    }
  }
  ensureTopbar() {
    const frame = this.querySelector(":scope > .dg-frame");
    let topbar = this.querySelector(":scope > .dg-topbar");
    if (!topbar) {
      topbar = document.createElement("div");
      topbar.className = "dg-topbar";
      const start = document.createElement("div");
      start.className = "dg-topbar-start";
      const end = document.createElement("div");
      end.className = "dg-topbar-end";
      topbar.append(start, end);
    }
    if (frame) {
      if (frame.previousElementSibling !== topbar) {
        frame.before(topbar);
      }
    } else if (!topbar.parentNode) {
      this.prepend(topbar);
    }
    let start = topbar.querySelector(":scope > .dg-topbar-start");
    let end = topbar.querySelector(":scope > .dg-topbar-end");
    if (!start) {
      start = document.createElement("div");
      start.className = "dg-topbar-start";
      topbar.insertBefore(start, end ?? null);
    }
    if (!end) {
      end = document.createElement("div");
      end.className = "dg-topbar-end";
      topbar.appendChild(end);
    }
    const siblings = [...topbar.childNodes];
    const startIndex = siblings.indexOf(start);
    const before = [];
    const after = [];
    const chips = topbar.querySelector(":scope > .dg-filter-chips");
    for (const [index, node] of siblings.entries()) {
      if (node === start || node === end || node === chips) {
        continue;
      }
      if (node.nodeType === Node.TEXT_NODE && (node.textContent ?? "").trim() === "" || node.nodeType === Node.COMMENT_NODE) {
        continue;
      }
      (index < startIndex ? before : after).push(node);
    }
    if (before.length) {
      start.prepend(...before);
    }
    if (after.length) {
      start.append(...after);
    }
    if (topbar.firstElementChild !== start) {
      topbar.insertBefore(start, topbar.firstChild);
    }
    if (topbar.lastElementChild !== (chips ?? end)) {
      topbar.append(end, ...chips ? [chips] : []);
    }
    return topbar;
  }
  renderSearch() {
    if (!this.options.searchable) {
      this.searchInput?.closest(".dg-search-field")?.remove();
      this.searchInput = null;
      return;
    }
    if (this.searchInput) {
      if (!this.contains(this.searchInput)) {
        this.searchInput = null;
      } else {
        this.searchInput.setAttribute("aria-label", this.labels.search);
        this.searchInput.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
        this.ensureTopbar();
        return;
      }
    }
    const input = document.createElement("input");
    input.type = "search";
    input.name = "search";
    input.className = "dg-search";
    input.setAttribute("placeholder", this.options.searchPlaceholder ?? `${this.labels.search}…`);
    input.setAttribute("aria-label", this.labels.search);
    input.value = this.#query.search;
    const field = document.createElement("span");
    field.className = "dg-search-field";
    const icon = document.createElement("span");
    icon.className = "dg-search-icon";
    icon.setAttribute("aria-hidden", "true");
    field.append(icon, input);
    styleControl(this, input, "input");
    textInputState.set(input, {
      composing: false,
      apply: debounce(() => this.commitSearch(), this.options.searchDelay)
    });
    const end = this.ensureTopbar().querySelector(":scope > .dg-topbar-end");
    end.insertBefore(field, end.querySelector(":scope > .dg-filters-toggle"));
    this.searchInput = input;
  }
  hasFilterPanel() {
    if (!this.options.filterable || this.options.filterDisplay !== "menu" || !supportsPopover()) {
      return false;
    }
    const columns = this.#ensureColumnProjection();
    if (columns.some((column) => column.field && column.renderFilterCell && this.isColumnFilterable(column))) {
      return false;
    }
    return columns.some((column) => this.#showsInFilterPanel(column));
  }
  #showsInFilterPanel(column) {
    return Boolean(column.field && !column.attr && !column.renderFilterCell && this.isColumnFilterable(column));
  }
  showFilters(field = null, anchor = null) {
    if (!this.hasFilterPanel() || !this.isConnected) {
      return false;
    }
    const panel = this.#ensureFilterPanel();
    closePopover(panel);
    this.#fillFilterPanel(field);
    if (!panel.querySelector(".dg-filter-panel-field")) {
      return false;
    }
    anchorPopover(panel, anchor, {
      focus: true,
      placement: anchor?.closest(".dg-filter-chips") ? "bottom-start" : undefined
    });
    panel.showPopover();
    return true;
  }
  #renderFilterChrome() {
    if (!this.thead || !this.isConnected || !this.headerRow) {
      return;
    }
    const toggle = this.querySelector(":scope > .dg-topbar .dg-filters-toggle");
    if (this.hasFilterPanel()) {
      this.#renderFiltersToggle(toggle);
    } else {
      toggle?.remove();
      closePopover(this.#filterPanel);
    }
    this.#renderFilterChips();
  }
  #renderFiltersToggle(toggle) {
    let button = toggle;
    if (!button) {
      button = document.createElement("button");
      button.type = "button";
      button.className = "dg-filters-toggle";
      button.setAttribute("aria-expanded", "false");
      styleControl(this, button, "action");
      const end = this.ensureTopbar().querySelector(":scope > .dg-topbar-end");
      const search = end.querySelector(":scope > .dg-search-field");
      if (search) {
        search.after(button);
      } else {
        end.prepend(button);
      }
    }
    button.setAttribute("popovertarget", this.#ensureFilterPanel().id);
    const count = Object.keys(this.#query.filters ?? {}).length;
    if (count) {
      const badge = document.createElement("span");
      badge.className = "dg-filters-count";
      badge.textContent = String(count);
      setIconLabel(button, this.labels.filters, " ", badge);
    } else {
      setIconLabel(button, this.labels.filters);
    }
  }
  #renderFilterChips() {
    const existing = this.querySelector(":scope > .dg-topbar .dg-filter-chips");
    const editable = this.hasFilterPanel();
    const items = this.#filterChipItems(editable);
    const signature = JSON.stringify([editable, items]);
    if (signature === this.#chipsSignature && (existing || !items.length)) {
      return;
    }
    this.#chipsSignature = signature;
    const group = existing ?? document.createElement("div");
    const active = document.activeElement;
    const buttons = [...group.querySelectorAll("button")];
    const focused = buttons.indexOf(active);
    const focusInGroup = active instanceof Element && group.contains(active);
    if (!items.length) {
      group.remove();
      if (focusInGroup) {
        (this.querySelector(":scope > .dg-topbar .dg-filters-toggle") ?? this.searchInput)?.focus();
      }
      return;
    }
    group.className = "dg-filter-chips";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", this.labels.activeFilters);
    const previous = new Map;
    for (const child of [...group.children]) {
      if (!(child instanceof HTMLElement) || !child.classList.contains("dg-filter-chip")) {
        continue;
      }
      const field = child.dataset.field;
      if (field) {
        previous.set(field, child);
      } else {
        child.remove();
      }
    }
    const ordered = [];
    for (const { field, text, editable: chipEditable } of items) {
      let chip = previous.get(field);
      previous.delete(field);
      const labelTag = chipEditable ? "button" : "span";
      if (chip?.querySelector(".dg-filter-chip-label")?.tagName.toLowerCase() !== labelTag) {
        chip?.remove();
        chip = undefined;
      }
      if (!chip) {
        chip = document.createElement("span");
        chip.className = "dg-filter-chip";
        chip.dataset.field = field;
        const label = document.createElement(labelTag);
        label.className = "dg-filter-chip-label";
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "dg-filter-chip-remove";
        chip.append(label, remove);
      }
      const label = chip.querySelector(".dg-filter-chip-label");
      if (label instanceof HTMLButtonElement) {
        label.type = "button";
        label.dataset.name = field;
        label.setAttribute("aria-haspopup", "dialog");
      }
      label.textContent = text;
      const remove = chip.querySelector(".dg-filter-chip-remove");
      remove.dataset.name = field;
      const name = this.formatLabel(this.labels.removeFilter, { filter: text });
      remove.setAttribute("aria-label", name);
      remove.title = name;
      ordered.push(chip);
    }
    for (let index = 0;index < ordered.length; index++) {
      const chip = ordered[index];
      if (group.children[index] !== chip) {
        group.insertBefore(chip, group.children[index] ?? null);
      }
    }
    for (const chip of previous.values()) {
      chip.remove();
    }
    let clear = group.querySelector(":scope > .dg-filters-clear");
    if (items.length > 1) {
      if (!clear) {
        clear = document.createElement("button");
        clear.type = "button";
        clear.className = "dg-filters-clear";
      }
      clear.textContent = this.labels.clearFilters;
      group.appendChild(clear);
    } else {
      clear?.remove();
    }
    if (!existing) {
      this.ensureTopbar().appendChild(group);
    }
    if (focusInGroup && active instanceof HTMLElement && document.activeElement !== active) {
      if (group.contains(active)) {
        active.focus();
      } else {
        const next = [...group.querySelectorAll("button")];
        next[Math.min(Math.max(focused, 0), next.length - 1)]?.focus();
      }
    }
  }
  #rowControlRepresentsFilter(column, state) {
    if (column.attr || !this.isColumnFilterable(column) || isColumnHidden(column)) {
      return false;
    }
    if (column.renderFilterCell) {
      return true;
    }
    const rendered = this.#filterControls().find((input) => input.closest("tr.dg-head-filters") && input.dataset.name === column.field);
    if (rendered) {
      return this.#controlRepresentsFilter(rendered, state);
    }
    return this.#columnControlRepresentsFilter(column, state);
  }
  #columnControlRepresentsFilter(column, state) {
    const type = getColumnFilterType(column);
    const mode = type === "select" && column.filterMultiple && supportsPopover() ? "multi" : type;
    const options = type === "select" ? this.getFilterOptions(column) : [];
    return filterControlCanRepresent(mode, Boolean(isPercentColumn(column)), state, options);
  }
  #filterChipItems(all) {
    if (!this.options.filterable) {
      return [];
    }
    const items = [];
    const columnsByField = new Map;
    for (const column of this.#ensureColumnProjection()) {
      if (column.field && !columnsByField.has(column.field)) {
        columnsByField.set(column.field, column);
      }
    }
    for (const [field, state] of Object.entries(this.#query.filters ?? {})) {
      const column = columnsByField.get(field) ?? null;
      const filter = state;
      if (!all && column && this.#rowControlRepresentsFilter(column, filter)) {
        continue;
      }
      const editable = Boolean(all && column && this.#showsInFilterPanel(column) && this.#columnControlRepresentsFilter(column, filter));
      const type = column ? getColumnFilterType(column) : "text";
      const text = this.formatLabel(this.labels.filterChip, {
        column: column?.title || field,
        value: filterDisplayText(filter, {
          type,
          percent: Boolean(column && isPercentColumn(column)),
          options: column && type === "select" ? this.getFilterOptions(column) : [],
          labels: this.labels
        })
      });
      items.push({ field, text, editable });
    }
    return items;
  }
  #ensureFilterPanel() {
    if (this.#filterPanel) {
      if (this.#filterPanel.parentNode !== this) {
        this.appendChild(this.#filterPanel);
      }
      return this.#filterPanel;
    }
    const panel = document.createElement("div");
    panel.id = randstr("dg-panel-");
    panel.className = "dg-filter-panel";
    panel.popover = "auto";
    panel.setAttribute("role", "dialog");
    panel.addEventListener("beforetoggle", (event) => this.#filterPanelToggling(event));
    attachPopoverPositioning(this, { selector: ".dg-filter-panel", placement: "bottom-end", distance: 2 });
    this.appendChild(panel);
    this.#filterPanel = panel;
    return panel;
  }
  #fillFilterPanel(field) {
    const panel = this.#ensureFilterPanel();
    this.#releaseFilterPanel();
    panel.setAttribute("aria-label", this.labels.filters);
    const filters = this.#query.filters ?? {};
    const columns = this.#ensureColumnProjection().filter((column) => this.#showsInFilterPanel(column) && column.field && (field ? column.field === field : !column.hidden || filters[column.field] !== undefined));
    for (const column of columns) {
      const row = document.createElement("div");
      row.className = "dg-filter-panel-field";
      const label = document.createElement("label");
      label.id = randstr("dg-label-");
      label.textContent = column.title || column.field || "";
      const control = this.createFilterElement(column, label);
      if (!(control instanceof HTMLDivElement)) {
        label.htmlFor = control.id;
        styleControl(this, control, control instanceof HTMLSelectElement ? "select" : "input");
      }
      row.append(label, this.#prepareFilterControl(control, column));
      panel.appendChild(row);
    }
    this.#registerFilterInputs(panel);
  }
  #releaseFilterPanel() {
    const panel = this.#filterPanel;
    if (!panel) {
      return;
    }
    const filters = { ...this.#query.filters ?? {} };
    let changed = false;
    for (const input of panel.querySelectorAll("input")) {
      const state = textInputState.get(input);
      if (!state?.apply.pending()) {
        continue;
      }
      state.apply.cancel();
      const name = input.dataset.name;
      if (!name) {
        continue;
      }
      const filter = this.#readFilterControl(input);
      if (JSON.stringify(filter) === JSON.stringify(filters[name])) {
        continue;
      }
      if (filter) {
        filters[name] = filter;
      } else {
        delete filters[name];
      }
      changed = true;
    }
    this.#cancelTextInputs(panel);
    panel.replaceChildren();
    releasePopovers(this);
    if (changed) {
      this.setQuery({ filters });
    }
  }
  #filterPanelToggling(event) {
    if (event.newState === "closed") {
      this.#releaseFilterPanel();
    }
  }
  #handleFilterChromeClick(target) {
    const button = target.closest(".dg-filters-toggle, .dg-filter-chip-label, .dg-filter-chip-remove, .dg-filters-clear");
    if (!(button instanceof HTMLButtonElement) || !this.ownsControl(button)) {
      return false;
    }
    const field = button.dataset.name ?? "";
    if (button.classList.contains("dg-filters-toggle")) {
      this.#fillFilterPanel(null);
    } else if (button.classList.contains("dg-filter-chip-label")) {
      this.showFilters(field, button);
    } else if (button.classList.contains("dg-filter-chip-remove")) {
      const { [field]: _removed, ...filters } = this.#query.filters ?? {};
      this.setQuery({ filters });
    } else {
      this.clearFilters();
    }
    return true;
  }
  commitSearch() {
    const input = this.searchInput;
    if (!input) {
      return;
    }
    const value = input.value;
    if (value !== "" && value.length < this.options.minSearchLength) {
      return;
    }
    if (value === this.#query.search) {
      return;
    }
    return this.setQuery({ search: value });
  }
  #adoptDeclarativeTable() {
    const tables = [
      ...this.querySelectorAll(":scope > table, :scope > .dg-frame > table, :scope > .dg-frame > .dg-scroll > table")
    ];
    const adopted = tables.find((table) => table.hasAttribute("data-dg-table"));
    const generated = tables.find((table) => table.hasAttribute("data-dg-generated-table"));
    if (adopted) {
      generated?.remove();
      return;
    }
    if (!generated) {
      return;
    }
    const supplied = tables.find((table) => table !== generated);
    if (!supplied) {
      return;
    }
    const caption = supplied.querySelector("caption");
    if (caption && !this.options.caption) {
      this.options.caption = caption.textContent.trim();
    }
    const { columns, sort } = parseDeclarativeTable(supplied);
    if (columns.length) {
      this.options.columns = columns;
    }
    if (supplied.querySelector("thead th[data-actions]")) {
      this.options.rowActions = true;
    }
    if (!this.options.initialQuery && sort.length) {
      this.#initialQuery.sort = sort;
      this.#query.sort = sort;
    }
    const effectiveColumns = columns.length ? columns : this.convertColumns(this.options.columns);
    if (!this.options.dataSource && !this.options.src && effectiveColumns.length) {
      this.options.dataSource = new ArrayDataSource(rowsFromTable(supplied, effectiveColumns, this.options.rowKey));
    }
    supplied.querySelector("thead > tr:first-child")?.remove();
    if (generated) {
      const tbody = generated.querySelector("tbody");
      supplied.querySelector("tbody")?.remove();
      supplied.querySelector("tfoot")?.remove();
      if (tbody) {
        supplied.appendChild(tbody);
      }
      generated.remove();
    }
    supplied.setAttribute("data-dg-table", "");
  }
  #wrapScroll() {
    let frame = this.querySelector(":scope > .dg-frame");
    if (!frame) {
      frame = document.createElement("div");
      frame.className = "dg-frame";
      const table = this.querySelector(":scope > table");
      const footer = this.querySelector(":scope > .dg-footer");
      this.insertBefore(frame, table ?? footer ?? null);
      if (table) {
        frame.appendChild(table);
      }
      if (footer) {
        frame.appendChild(footer);
      } else {
        const fallback = document.createElement("div");
        fallback.className = "dg-footer";
        fallback.setAttribute("hidden", "");
        frame.appendChild(fallback);
      }
    }
    let scroll = frame.querySelector(":scope > .dg-scroll");
    if (!scroll) {
      scroll = document.createElement("div");
      scroll.className = "dg-scroll";
      const table = frame.querySelector(":scope > table") ?? this.querySelector(":scope > table");
      const footer = frame.querySelector(":scope > .dg-footer");
      frame.insertBefore(scroll, footer ?? frame.firstChild);
      if (table) {
        scroll.appendChild(table);
      }
    } else {
      scroll.className = "dg-scroll";
    }
    if (this.querySelector(":scope > .dg-topbar")) {
      this.ensureTopbar();
    }
    const footer = frame.querySelector(":scope > .dg-footer");
    if (footer && footer.previousElementSibling !== scroll) {
      frame.appendChild(footer);
    }
    this.scrollEl = scroll;
    const table = scroll.querySelector(":scope > table");
    if (table) {
      this.table = table;
    }
  }
  #syncScrollTabStop() {
    const scroll = this.scrollEl;
    if (!scroll) {
      return;
    }
    const scrollable = scroll.scrollHeight > scroll.clientHeight || scroll.scrollWidth > scroll.clientWidth;
    scroll.tabIndex = scrollable ? 0 : -1;
  }
  #observeScrollability() {
    this.#scrollObserver?.disconnect();
    this.#scrollObserver = new ResizeObserver(() => this.#syncScrollTabStop());
    this.#scrollObserver.observe(this.scrollEl);
    if (this.table) {
      this.#scrollObserver.observe(this.table);
    }
    this.#syncScrollTabStop();
  }
  async _connected() {
    this.#readInstanceLabels();
    if (!this.#seeded) {
      this.#applyStateBlock();
    }
    this.#adoptDeclarativeTable();
    this.#collectCellTemplates();
    this.table = this.querySelector("table");
    this.#wrapScroll();
    this.#observeScrollability();
    this.btnFirst = this.querySelector(".dg-btn-first");
    this.btnPrev = this.querySelector(".dg-btn-prev");
    this.btnNext = this.querySelector(".dg-btn-next");
    this.btnLast = this.querySelector(".dg-btn-last");
    this.btnMore = this.querySelector(".dg-load-more");
    this.selectPerPage = this.querySelector(".dg-select-per-page");
    this.inputPage = this.querySelector(".dg-input-page");
    refreshControlClasses(this);
    for (const control of [this.btnFirst, this.btnPrev, this.btnNext, this.btnLast, this.btnMore]) {
      if (control)
        styleControl(this, control, "button");
    }
    if (this.inputPage)
      styleControl(this, this.inputPage, "input");
    if (this.selectPerPage)
      styleControl(this, this.selectPerPage, "select");
    this.#syncSelectionOptions();
    on(this, CORE_EVENTS, this);
    this.showPageSizeChanged();
    this.showPageInputChanged();
    this.setupDataSource();
    this.setupInitialState();
    const cycle = this.#cycle;
    for (const plugin of Object.values(this.#plugins)) {
      await plugin.connected?.();
      if (cycle !== this.#cycle) {
        return;
      }
    }
    this.setAttribute("dir", this.options.dir);
    this.snapColumnsChanged();
    this.populatePageSizes();
    this.updateLabels();
    this.renderSearch();
    await this.init();
  }
  _disconnected() {
    this.#cycle++;
    this.#loadObserver?.disconnect();
    this.#loadObserver = null;
    this.#scrollObserver?.disconnect();
    this.#scrollObserver = null;
    this.#controller?.abort();
    this.#requestSeq++;
    this.loading = false;
    this.removeAttribute("data-loading");
    for (const input of this.querySelectorAll("input")) {
      const state = textInputState.get(input);
      state?.apply.cancel();
      if (state) {
        state.composing = false;
      }
    }
    releasePopovers(this);
    if (this.#filterPanel) {
      this.#cancelTextInputs(this.#filterPanel);
      closePopover(this.#filterPanel);
      this.#filterPanel.replaceChildren();
    }
    this.querySelector(":scope > .dg-topbar .dg-filters-toggle")?.setAttribute("aria-expanded", "false");
    off(this, CORE_EVENTS, this);
    if (this.#frozenFrame !== null) {
      cancelAnimationFrame(this.#frozenFrame);
      this.#frozenFrame = null;
    }
    for (const plugin of Object.values(this.#plugins)) {
      plugin.disconnected?.();
    }
  }
  handleEvent(event) {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    switch (event.type) {
      case "click":
        this.#handleClick(event, target);
        break;
      case "change":
        this.#handleChange(event, target);
        break;
      case "input":
        this.#handleInput(target);
        break;
      case "keydown":
        this.#handleKeydown(event, target);
        break;
      case "mouseover":
        this.#handleMouseover(target);
        break;
      case "compositionstart":
        this.#handleComposition(target, true);
        break;
      case "compositionend":
        this.#handleComposition(target, false);
        break;
      default:
        super.handleEvent(event);
    }
  }
  ownsControl(element) {
    return Boolean(element && element.closest("data-grid") === this);
  }
  #handleMouseover(target) {
    const cell = target.closest("tbody td");
    if (!cell || !this.ownsControl(cell)) {
      return;
    }
    const generated = cell.hasAttribute("data-dg-overflow-title");
    if (cell.hasAttribute("title") && !generated) {
      return;
    }
    const truncated = !cell.classList.contains("dg-wrap") && cell.scrollWidth > cell.clientWidth;
    const text = cell.textContent.trim();
    if (truncated && text) {
      cell.title = text;
      cell.setAttribute("data-dg-overflow-title", "");
    } else if (generated) {
      cell.removeAttribute("title");
      cell.removeAttribute("data-dg-overflow-title");
    }
  }
  #cancelTextInputs(root) {
    for (const input of root.querySelectorAll("input")) {
      textInputState.get(input)?.apply.cancel();
      textInputState.delete(input);
    }
  }
  #handleClick(event, target) {
    const pager = target.closest(".dg-btn-first, .dg-btn-prev, .dg-btn-next, .dg-btn-last");
    if (pager && this.ownsControl(pager)) {
      if (pager.classList.contains("dg-btn-first"))
        return this.getFirst();
      if (pager.classList.contains("dg-btn-prev"))
        return this.getPrev();
      if (pager.classList.contains("dg-btn-next"))
        return this.getNext();
      if (pager.classList.contains("dg-btn-last"))
        return this.getLast();
      return;
    }
    const more = target.closest(".dg-load-more");
    if (more && this.ownsControl(more)) {
      return this.loadMore();
    }
    if (this.#handleFilterChromeClick(target)) {
      return;
    }
    const sortButton = target.closest(".dg-sort");
    if (sortButton && this.ownsControl(sortButton)) {
      const th = sortButton.closest("th.dg-sortable");
      if (th) {
        return this.sortData(th);
      }
    }
    const tr = target.closest("tr.dg-data-row");
    if (tr && this.ownsControl(tr) && this.options.rowClick !== "none") {
      const rowIndex = Number(tr.dataset.rowIndex);
      const row = this.rows[rowIndex];
      if (row) {
        return this.#handleRowClick(event, row, rowIndex);
      }
    }
  }
  #isRowClickExcluded(event) {
    const selector = this.#excludedRowElementSelector;
    const path = typeof event.composedPath === "function" ? event.composedPath() : [event.target];
    for (const node of path) {
      if (node instanceof Element && node.matches(selector)) {
        return true;
      }
    }
    return false;
  }
  #handleRowClick(event, row, rowIndex) {
    if (this.#isRowClickExcluded(event)) {
      return;
    }
    if (!dispatch(this, "rowClick", {
      row,
      rowKey: this.resolveRowKey(row, rowIndex),
      rowIndex,
      originalEvent: event
    }, { cancelable: true })) {
      return;
    }
    if (this.options.rowClick === "select") {
      if (this.options.selectable) {
        return this.toggleRow(row, rowIndex);
      }
      return;
    }
    if (this.options.rowClick === "action") {
      const rowActions = this.getPlugin("RowActions");
      return rowActions?.activateDefaultAction(rowIndex);
    }
  }
  #handleChange(event, target) {
    const pageSize = target.closest(".dg-select-per-page");
    if (this.ownsControl(pageSize)) {
      return this.changePerPage();
    }
    const page = target.closest(".dg-input-page");
    if (this.ownsControl(page)) {
      return this.gotoPage();
    }
    const filter = target.closest(this.#filterSelector);
    if (filter && this.ownsControl(filter) && /select/i.test(filter.tagName)) {
      return this.#commitFilterControl(filter);
    }
    const multi = target.closest(".dg-multiselect");
    if (multi && this.ownsControl(multi)) {
      updateMultiSelectSummary(multi);
      return this.#commitFilterControl(multi);
    }
  }
  #handleInput(target) {
    const search = target.closest(".dg-search");
    if (this.ownsControl(search)) {
      this.#clearSelectionIfNeeded();
      const state = textInputState.get(search);
      if (state && !state.composing) {
        state.apply();
      }
      return;
    }
    const filter = target.closest(this.#filterSelector);
    if (this.ownsControl(filter)) {
      const state = textInputState.get(filter);
      if (state && !state.composing) {
        state.apply();
      }
    }
  }
  #handleKeydown(event, target) {
    if (event.key === "Enter") {
      const page = target.closest(".dg-input-page");
      if (this.ownsControl(page)) {
        event.preventDefault();
        return this.gotoPage();
      }
      const state = textInputState.get(target);
      if (this.ownsControl(target) && state && !state.composing && !event.isComposing) {
        event.preventDefault();
        state.apply.flush();
        return;
      }
    }
    if (event.key === "Escape") {
      const input = target;
      const state = textInputState.get(input);
      if (this.ownsControl(target.closest(".dg-search")) && state && input.value) {
        input.value = "";
        state.apply.cancel();
        return this.commitSearch();
      }
      const filter = target.closest(this.#filterSelector);
      if (this.ownsControl(filter) && state && input.value && !filter?.closest(".dg-filter-panel")) {
        input.value = "";
        state.apply.cancel();
        return this.#commitFilterControl(filter);
      }
    }
  }
  #handleComposition(target, composing) {
    const input = target.closest(`.dg-search, ${this.#filterSelector}`);
    if (!input || !this.ownsControl(input)) {
      return;
    }
    const state = textInputState.get(input);
    if (!state) {
      return;
    }
    state.composing = composing;
    if (!composing) {
      state.apply();
    }
  }
  init() {
    const seed = this.#takeInitialResult();
    if (!seed && this.#deferInitialLoad()) {
      this.configureUi();
      this.classList.add("dg-initialized");
      this.fireEvents = true;
      this.#lazyPending = true;
      this.#observeInitialLoad();
      this.log("initialized (lazy)");
      return;
    }
    return this.#load(seed).finally(() => {
      if (!this.isConnected)
        return;
      this.configureUi();
      this.classList.add("dg-initialized");
      this.fireEvents = true;
      this.log("initialized");
    });
  }
  #deferInitialLoad() {
    return this.options.loading === "lazy" && (Boolean(this.options.src) || Boolean(this.options.dataSource));
  }
  #observeInitialLoad() {
    this.#loadObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) {
        return;
      }
      this.#loadObserver?.disconnect();
      this.#loadObserver = null;
      this.#lazyPending = false;
      this.load().finally(() => this.configureUi());
    }, { rootMargin: "200px 0px" });
    this.#loadObserver.observe(this);
  }
  getCol(field) {
    for (const col of this.options.columns) {
      if (col.field === field) {
        return col;
      }
    }
    return null;
  }
  getColProp(field, prop) {
    const c = this.getCol(field);
    return c ? c[prop] : null;
  }
  setColProp(field, prop, val) {
    const c = this.#configuredColumn(field);
    if (c) {
      c[prop] = val;
    }
  }
  #configuredColumn(field) {
    if (typeof field === "string") {
      return this.getCol(field);
    }
    const id = this.getColumnId(field);
    return this.options.columns.find((column) => this.getColumnId(column) === id) ?? null;
  }
  getColumnId(column) {
    return column.id ?? column.field ?? "";
  }
  getColumnById(id) {
    return this.getColumns().find((column) => this.getColumnId(column) === id) ?? null;
  }
  #createColumnCell(tag, column) {
    const cell = document.createElement(tag);
    cell.dataset.columnId = this.getColumnId(column);
    applyColumnDefinition(cell, column);
    const align = getColumnAlign(column);
    if (align) {
      cell.dataset.align = align;
    }
    if (tag === "td" && column.format) {
      cell.dataset.format = column.format;
    }
    return cell;
  }
  visibleColumns() {
    return this.options.columns.filter((col) => {
      return !isColumnHidden(col);
    });
  }
  isColumnSortable(column) {
    return Boolean(this.options.sortable && column.sortable !== false);
  }
  isColumnFilterable(column) {
    return Boolean(this.options.filterable && column.filterable !== false);
  }
  hiddenColumns() {
    return this.options.columns.filter((col) => {
      return isColumnHidden(col);
    });
  }
  syncColumnVisibility() {
    this.#columns = this.buildColumns();
    for (const column of this.getColumns()) {
      const id = this.getColumnId(column);
      const hidden = isColumnHidden(column);
      for (const cell of this.querySelectorAll("[data-column-id]")) {
        if (cell.getAttribute("data-column-id") !== id || cell.closest("data-grid") !== this) {
          continue;
        }
        cell.toggleAttribute("hidden", hidden);
        cell.classList.toggle("dg-responsive-hidden", isColumnFolded(column));
      }
    }
    this.#syncSpanningCells();
    this.#syncAggregateVisibility();
    this.#renderFilterChips();
    this.renderFooter();
    this.queueFrozenSync();
  }
  #syncAggregateVisibility() {
    const footer = this.table?.tFoot;
    if (footer) {
      footer.hidden = !this.getColumns().some((column) => isSummaryColumn(column) && !isColumnHidden(column));
    }
  }
  #syncSpanningCells() {
    const colspan = Math.max(1, this.columnsLength(true));
    for (const cell of this.querySelectorAll("[data-dg-span-columns]")) {
      cell.setAttribute("colspan", String(colspan));
    }
  }
  queueFrozenSync() {
    if (this.#frozenFrame !== null) {
      return;
    }
    this.#frozenFrame = requestAnimationFrame(() => {
      this.#frozenFrame = null;
      this.syncFrozenColumns();
    });
  }
  syncFrozenColumns() {
    if (!this.headerRow || !this.scrollEl) {
      return;
    }
    for (const cell of this.querySelectorAll("[data-frozen-edge]")) {
      cell.removeAttribute("data-frozen-edge");
    }
    this.#syncFrozenSide("start");
    this.#syncFrozenSide("end");
  }
  #syncFrozenSide(side) {
    const ordered = this.getColumns().filter((column) => column.frozen === side && !isColumnHidden(column) && !column.attr);
    if (side === "end") {
      ordered.reverse();
    }
    let offset = 0;
    let edgeCells = [];
    for (const column of ordered) {
      const id = this.getColumnId(column);
      const cells = [...this.querySelectorAll("[data-column-id]")].filter((cell) => cell.getAttribute("data-column-id") === id && cell.closest("data-grid") === this);
      const header = cells.find((cell) => cell.parentElement?.classList.contains("dg-head-columns"));
      if (!header) {
        continue;
      }
      for (const cell of cells) {
        cell.style.setProperty("--dg-frozen-offset", `${offset}px`);
      }
      edgeCells = cells;
      offset += header.offsetWidth;
    }
    for (const cell of edgeCells) {
      cell.setAttribute("data-frozen-edge", "");
    }
    this.scrollEl.style.setProperty(side === "start" ? "--dg-frozen-start-width" : "--dg-frozen-end-width", `${offset}px`);
  }
  oncolumnResized() {
    this.queueFrozenSync();
  }
  oncolumnReordered() {
    this.queueFrozenSync();
  }
  oncolumnVisibility() {
    this.queueFrozenSync();
  }
  showColumn(field, render = true) {
    const column = this.#configuredColumn(field);
    this.setColProp(field, "hidden", false);
    if (render)
      this.syncColumnVisibility();
    dispatch(this, "columnVisibility", {
      ...this.#columnVisibilityDetail(field, column),
      visibility: "visible"
    });
  }
  hideColumn(field, render = true) {
    const column = this.#configuredColumn(field);
    this.setColProp(field, "hidden", true);
    if (render)
      this.syncColumnVisibility();
    dispatch(this, "columnVisibility", {
      ...this.#columnVisibilityDetail(field, column),
      visibility: "hidden"
    });
  }
  #columnVisibilityDetail(field, column) {
    return {
      col: typeof field === "string" ? field : column?.field ?? field.field ?? "",
      id: column ? this.getColumnId(column) : typeof field === "string" ? field : this.getColumnId(field)
    };
  }
  columnsLength(visibleOnly = false) {
    let len = 0;
    for (const col of this.getColumns()) {
      if (visibleOnly && isColumnHidden(col)) {
        continue;
      }
      if (!col.attr) {
        len++;
      }
    }
    return len;
  }
  configureUi() {
    if (!this.table)
      return this;
    this.table.style.visibility = "hidden";
    this.renderTable();
    if (!this.options.responsive) {
      this.table.style.visibility = "visible";
    }
    this.#setNoData(this.tbody);
    this.#syncPageInput();
    return this;
  }
  resolveRowKey(row, index = 0) {
    const rowKey = this.options.rowKey;
    let key;
    if (typeof rowKey === "function") {
      key = rowKey(row);
    } else if (rowKey) {
      key = row[rowKey];
    }
    return key === undefined || key === null ? String(index) : String(key);
  }
  getRowLabel(row, index = 0) {
    const resolver = this.options.rowLabel;
    if (typeof resolver === "function") {
      return String(resolver(row, index));
    }
    if (typeof resolver === "string" && resolver) {
      const v = row?.[resolver];
      if (v !== undefined && v !== null && v !== "") {
        return String(v);
      }
    }
    return this.resolveRowKey(row, index);
  }
  isRowSelected(row, index = 0) {
    const key = this.resolveRowKey(row, index);
    const sel = this.#selection;
    return sel.mode === "all" ? !sel.except.has(key) : sel.ids.has(key);
  }
  findRowByKey(rowKey) {
    const wanted = String(rowKey);
    return this.rows.find((row, index) => this.resolveRowKey(row, index) === wanted);
  }
  updateRow(rowKey, patch) {
    const row = this.findRowByKey(rowKey);
    if (!row) {
      return false;
    }
    Object.assign(row, patch);
    this.renderBody();
    return true;
  }
  removeRow(rowKey) {
    const ds = this.dataSource;
    if (!ds || !Array.isArray(ds.rows)) {
      return false;
    }
    const wanted = String(rowKey);
    const row = this.findRowByKey(wanted);
    const index = row ? ds.rows.indexOf(row) : ds.rows.findIndex((row) => {
      const key = typeof this.options.rowKey === "function" ? this.options.rowKey(row) : this.options.rowKey ? row[this.options.rowKey] : undefined;
      return key != null && String(key) === wanted;
    });
    if (index === -1) {
      return false;
    }
    ds.rows.splice(index, 1);
    this.refresh();
    return true;
  }
  getActionsForRow(row) {
    if (row.$actions === undefined) {
      return this.options.actions;
    }
    const definitions = {};
    for (const [name, definition] of Object.entries(this.meta?.actions ?? {})) {
      definitions[name] = { name, ...definition };
    }
    for (const action of this.options.actions) {
      definitions[action.name] = { ...definitions[action.name], ...action };
    }
    const resolved = [];
    for (const item of row.$actions) {
      if (typeof item === "string") {
        const definition = definitions[item];
        if (definition) {
          resolved.push(definition);
        }
      } else if (item && typeof item === "object") {
        const base = definitions[item.name];
        resolved.push(base ? { ...base, ...item } : item);
      }
    }
    return resolved;
  }
  getSelectionState() {
    return {
      mode: this.#selection.mode,
      ids: new Set(this.#selection.ids),
      except: new Set(this.#selection.except)
    };
  }
  selectRow(row, index = 0) {
    const key = this.resolveRowKey(row, index);
    const sel = this.#selection;
    if (this.options.singleSelect) {
      sel.mode = "explicit";
      sel.ids.clear();
      sel.except.clear();
      sel.ids.add(key);
    } else if (sel.mode === "all") {
      sel.except.delete(key);
    } else {
      sel.ids.add(key);
    }
    this.#selectionChanged();
  }
  deselectRow(row, index = 0) {
    const key = this.resolveRowKey(row, index);
    const sel = this.#selection;
    if (sel.mode === "all") {
      sel.except.add(key);
    } else {
      sel.ids.delete(key);
    }
    this.#selectionChanged();
  }
  toggleRow(row, index = 0) {
    if (this.isRowSelected(row, index)) {
      this.deselectRow(row, index);
    } else {
      this.selectRow(row, index);
    }
  }
  selectAll() {
    if (this.options.selectVisibleOnly) {
      const ids = new Set(this.rows.map((row, i) => this.resolveRowKey(row, i)));
      this.#selection = { mode: "explicit", ids, except: new Set };
    } else {
      this.#selection = { mode: "all", ids: new Set, except: new Set };
    }
    this.#selectionChanged();
  }
  selectAllMatching() {
    if (this.options.singleSelect) {
      return;
    }
    this.#selection = { mode: "all", ids: new Set, except: new Set };
    this.#selectionChanged();
  }
  clearSelection() {
    this.#selection = { mode: "explicit", ids: new Set, except: new Set };
    this.#selectionChanged();
  }
  #clearSelectionIfNeeded() {
    const selection = this.#selection;
    if (selection.mode === "explicit" && selection.ids.size === 0) {
      return;
    }
    this.clearSelection();
  }
  getSelection(...keys) {
    const selected = [];
    for (let i = 0;i < this.rows.length; i++) {
      const row = this.rows[i];
      if (!this.isRowSelected(row, i)) {
        continue;
      }
      if (keys.length === 0) {
        selected.push(row);
      } else if (keys.length === 1) {
        selected.push(row[keys[0]]);
      } else {
        selected.push(Object.fromEntries(keys.map((k) => [k, row[k]])));
      }
    }
    return this.options.singleSelect ? selected[0] ?? {} : selected;
  }
  #selectionChanged() {
    const tbody = this.tbody;
    if (tbody) {
      const trs = Array.from(tbody.querySelectorAll("tr.dg-data-row"));
      for (let i = 0;i < this.rows.length; i++) {
        const tr = trs[i];
        if (!tr) {
          continue;
        }
        if (this.isRowSelected(this.rows[i], i)) {
          tr.setAttribute("data-selected", "");
        } else {
          tr.removeAttribute("data-selected");
        }
      }
    }
    dispatch(this, "selectionChange", { selectionState: this.getSelectionState() });
  }
  getFirst() {
    if (this.loading) {
      return;
    }
    return this.setQuery({ page: 1 });
  }
  getLast() {
    if (this.loading) {
      return;
    }
    return this.setQuery({ page: this.pages });
  }
  getPrev() {
    if (this.loading) {
      return;
    }
    return this.setQuery({ page: Math.max(1, this.#query.page - 1) });
  }
  getNext() {
    if (this.loading) {
      return;
    }
    return this.setQuery({ page: this.#query.page + 1 });
  }
  gotoPage() {
    if (!this.inputPage) {
      return;
    }
    const pages = this.totalPages();
    const page = Number.parseInt(this.inputPage.value);
    const clamped = Number.isFinite(page) ? Math.min(Math.max(1, page), pages) : this.#query.page;
    if (clamped === this.#query.page) {
      this.#syncPageInput();
      return;
    }
    return this.setQuery({ page: clamped });
  }
  changePerPage() {
    const select = this.selectPerPage;
    if (!select) {
      return;
    }
    const pageSize = Number.parseInt(select.options[select.selectedIndex].value);
    return this.setQuery({ pageSize });
  }
  getColumnSortDirection(field) {
    const s = (this.#query.sort || []).find((x) => x.field === field);
    return s?.direction ?? null;
  }
  sortData(baseCol = null) {
    this.log("sort data");
    let col = baseCol;
    if (col) {
      const field = col.getAttribute("field");
      const column = field ? this.getCol(field) : null;
      if (column && !this.isColumnSortable(column)) {
        this.log("sorting prevented because column is not sortable");
        return;
      }
    }
    if (col === null) {
      col = this.querySelector("thead tr.dg-head-columns th[aria-sort]");
    }
    if (!col) {
      return;
    }
    const current = col.getAttribute("aria-sort");
    let next;
    if (!current) {
      next = "ascending";
    } else if (current === "ascending") {
      next = "descending";
    } else {
      next = null;
    }
    const sort = next === null ? [] : [
      {
        field: col.getAttribute("field") ?? "",
        direction: next === "ascending" ? "asc" : "desc"
      }
    ];
    return this.setQuery({ sort });
  }
  #sort(columnName, direction) {
    if (direction !== "none") {
      const column = this.getCol(columnName);
      if (column && !this.isColumnSortable(column)) {
        this.log("sorting prevented because column is not sortable");
        return Promise.resolve();
      }
    }
    return this.setQuery({ sort: direction === "none" ? [] : [{ field: columnName, direction }] });
  }
  sortAsc(columnName) {
    return this.#sort(columnName, "asc");
  }
  sortDesc(columnName) {
    return this.#sort(columnName, "desc");
  }
  sortNone(columnName) {
    return this.#sort(columnName, "none");
  }
  clearFilters() {
    for (const input of this.#filterControls()) {
      textInputState.get(input)?.apply.cancel();
      if (input.dataset.filterMode === "multi") {
        clearMultiSelect(input);
      } else {
        input.value = "";
      }
    }
    return this.setQuery({ filters: {} });
  }
  #filterControls() {
    return [...this.querySelectorAll(this.#filterSelector)].filter((input) => input instanceof HTMLElement && input.dataset.name && input.closest("data-grid") === this);
  }
  setSearch(search) {
    return this.setQuery({ search: typeof search === "string" ? search : `${search ?? ""}` });
  }
  clearSearch() {
    return this.setSearch("");
  }
  filterData() {
    this.log("filter data");
    const filters = { ...this.#query.filters ?? {} };
    for (const input of this.#filterControls()) {
      const name = input.dataset.name;
      const state = filters[name];
      if (state && !this.#controlRepresentsFilter(input, state)) {
        continue;
      }
      const filter = this.#readFilterControl(input);
      if (filter) {
        filters[name] = filter;
      } else {
        delete filters[name];
      }
    }
    return this.setQuery({ filters });
  }
  #controlRepresentsFilter(input, filter) {
    if (!input.classList.contains("dg-filter-control")) {
      return true;
    }
    const mode = input.dataset.filterMode ?? "";
    let options = [];
    if (mode === "multi") {
      options = [...input.querySelectorAll(".dg-multiselect-panel input[data-value]")].map((box) => ({
        value: box.dataset.value ?? "",
        text: ""
      }));
    } else if (input instanceof HTMLSelectElement) {
      options = [...input.options].map((option) => ({ value: option.value, text: option.text }));
    }
    return filterControlCanRepresent(mode, input.dataset.percent === "true", filter, options);
  }
  #commitFilterControl(input) {
    const name = input.dataset.name;
    if (!name || !input.classList.contains("dg-filter-control")) {
      return this.filterData();
    }
    const filter = this.#readFilterControl(input);
    const filters = { ...this.#query.filters ?? {} };
    if (filter) {
      filters[name] = filter;
    } else {
      delete filters[name];
    }
    return this.setQuery({ filters });
  }
  #readFilterControl(input) {
    if (input.dataset.filterMode === "multi") {
      const values = readMultiSelect(input);
      return values.length ? { operator: "in", value: values } : undefined;
    }
    const value = input.value;
    if (!value) {
      return;
    }
    const mode = input.dataset.filterMode;
    if (mode === "text") {
      return parseTextFilterQuery(value);
    }
    if (mode === "boolean") {
      return { operator: "eq", value: value === "true" };
    }
    if (mode === "number") {
      const parsed = parseTextFilterQuery(value);
      const number = Number(parsed.value);
      const isPercent = input.dataset.percent === "true";
      return {
        operator: parsed.operator,
        value: Number.isFinite(number) ? isPercent ? number / 100 : number : parsed.value
      };
    }
    if (mode === "date") {
      return parseDateFilterQuery(value);
    }
    return { operator: /select/i.test(input.tagName) ? "eq" : "contains", value };
  }
  renderTable() {
    this.log("render table");
    this.#collectCellTemplates();
    this.#columns = this.buildColumns();
    this.#warnUnmatchedCellTemplates();
    this.runPlugins("beforeRender");
    this.updateTableLabel();
    this.renderHeader();
    this.renderFooter();
    this.#renderAggregates();
    this.#renderFilterChrome();
    this.runPlugins("afterRender", "table");
    this.queueFrozenSync();
    this.#syncScrollTabStop();
  }
  updateTableLabel() {
    const table = this.table;
    if (!table) {
      return;
    }
    const caption = this.options.caption;
    let cap = table.querySelector("caption");
    if (caption) {
      if (!cap) {
        cap = document.createElement("caption");
        table.insertBefore(cap, table.firstChild);
      }
      cap.textContent = caption;
      table.removeAttribute("aria-labelledby");
      table.removeAttribute("aria-label");
      this.scrollEl.setAttribute("role", "region");
      this.scrollEl.setAttribute("aria-label", caption);
      this.scrollEl.removeAttribute("aria-labelledby");
    } else {
      cap?.remove();
      const labelledby = this.getAttribute("aria-labelledby");
      const ariaLabel = this.getAttribute("aria-label");
      if (labelledby) {
        table.setAttribute("aria-labelledby", labelledby);
        table.removeAttribute("aria-label");
        this.scrollEl.setAttribute("role", "region");
        this.scrollEl.setAttribute("aria-labelledby", labelledby);
        this.scrollEl.removeAttribute("aria-label");
      } else if (ariaLabel) {
        table.setAttribute("aria-label", ariaLabel);
        table.removeAttribute("aria-labelledby");
        this.scrollEl.setAttribute("role", "region");
        this.scrollEl.setAttribute("aria-label", ariaLabel);
        this.scrollEl.removeAttribute("aria-labelledby");
      } else {
        table.removeAttribute("aria-labelledby");
        table.removeAttribute("aria-label");
        this.scrollEl.removeAttribute("role");
        this.scrollEl.removeAttribute("aria-labelledby");
        this.scrollEl.removeAttribute("aria-label");
      }
    }
  }
  renderHeader() {
    this.log("render header");
    const thead = this.thead;
    this.createColumnHeaders(thead);
    this.createColumnFilters(thead);
    dispatch(this, "headerRendered");
  }
  renderFooter() {
    this.log("render footer");
    const footer = this.footerEl;
    if (!footer)
      return;
    const hide = this.options.pager === "more" ? this.options.autohidePager && this.total === 0 : this.options.autohidePager && this.totalPages() <= 1;
    footer.toggleAttribute("hidden", hide);
  }
  createColumnHeaders(thead) {
    const availableWidth = this.scrollEl.clientWidth;
    const colMaxWidth = Math.round(availableWidth / this.columnsLength(true) * 2);
    const tr = document.createElement("tr");
    this.headerRow = tr;
    tr.setAttribute("class", "dg-head-columns");
    const oldRow = thead?.querySelector("tr.dg-head-columns") ?? null;
    let sampleTh = oldRow?.querySelector("th") ?? null;
    this.log("createColumnHeaders - sampleTh", sampleTh);
    let seededSample = false;
    if (!sampleTh) {
      sampleTh = document.createElement("th");
      if (oldRow) {
        oldRow.appendChild(sampleTh);
      } else {
        seededSample = true;
        tr.appendChild(sampleTh);
        thead?.appendChild(tr);
      }
    }
    this.log("createColumnHeaders - columns", this.getColumns());
    for (const column of this.getColumns()) {
      if (column.attr) {
        continue;
      }
      tr.appendChild(this.#createHeaderColumn(column, {
        sampleTh,
        availableWidth,
        colMaxWidth
      }));
    }
    if (seededSample) {
      sampleTh.remove();
    }
    if (thead && oldRow) {
      thead.replaceChild(tr, oldRow);
    }
    this.#fitHeaderWidths(thead, tr, availableWidth);
  }
  #createHeaderColumn(column, { sampleTh, availableWidth, colMaxWidth }) {
    const th = document.createElement("th");
    th.setAttribute("scope", "col");
    th.setAttribute("data-column-id", this.getColumnId(column));
    if (!column.virtual) {
      th.setAttribute("id", randstr("dg-col-"));
      th.setAttribute("field", column.field ?? "");
    }
    const ctx = { grid: this, column, sampleTh, availableWidth, colMaxWidth };
    if (column.renderHeaderCell) {
      column.renderHeaderCell(th, ctx);
    } else {
      this.renderDefaultHeaderCell(th, ctx);
    }
    applyColumnDefinition(th, column);
    const align = getColumnAlign(column);
    if (align) {
      th.dataset.align = align;
    }
    return th;
  }
  #fitHeaderWidths(thead, tr, availableWidth) {
    if (!thead || thead.offsetWidth <= availableWidth) {
      return;
    }
    this.log(`adjust width to fix size, ${thead.offsetWidth} > ${availableWidth}`);
    const scrollbarWidth = this.scrollEl.offsetWidth - this.scrollEl.clientWidth;
    let diff = thead.offsetWidth - availableWidth - scrollbarWidth;
    if (this.options.responsive) {
      diff += scrollbarWidth;
    }
    const thWithWidth = tr.querySelectorAll("th[width]");
    for (const th of thWithWidth) {
      if (th.classList.contains("dg-not-resizable") || diff <= 0) {
        continue;
      }
      const actualWidth = Number.parseInt(th.getAttribute("width") ?? "");
      const minWidth = Number.parseInt(th.dataset.minWidth ?? "") || 0;
      if (actualWidth > minWidth) {
        const newWidth = Math.max(minWidth, actualWidth - diff);
        diff -= actualWidth - newWidth;
        th.setAttribute("width", String(newWidth));
      }
    }
  }
  renderDefaultHeaderCell(th, ctx) {
    const { column, sampleTh } = ctx;
    const sortable = this.isColumnSortable(column);
    if (this.options.responsive) {
      th.setAttribute("data-responsive", String(column.responsive || ""));
    }
    this.#applyHeaderSizing(th, column, sampleTh);
    this.#renderHeaderContent(th, column, sortable);
  }
  #applyHeaderSizing(th, column, sampleTh) {
    const defaults = getFormatDefaults(column.format, column.formatOptions);
    const intrinsicWidth = getTextWidth(column.title ?? "", sampleTh ?? document.body, true) + 20;
    const effectiveMin = Math.max(MIN_COLUMN_WIDTH, intrinsicWidth, column.minWidth ?? 0, defaults?.minWidth ?? 0);
    th.dataset.minWidth = `${effectiveMin}`;
    const preferredWidth = column.width || defaults?.width;
    if (preferredWidth !== undefined && Number.isFinite(preferredWidth)) {
      const width = Math.max(effectiveMin, preferredWidth);
      th.setAttribute("width", String(width));
      th.dataset.preferredWidth = String(width);
    } else {
      th.removeAttribute("width");
      delete th.dataset.preferredWidth;
    }
  }
  #renderHeaderContent(th, column, sortable) {
    if (sortable) {
      th.classList.add("dg-sortable");
      const direction = this.getColumnSortDirection(column.field ?? "");
      if (direction) {
        th.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
        th.setAttribute("data-sort", direction);
      }
      const button = document.createElement("button");
      button.type = "button";
      button.classList.add("dg-sort");
      const label = document.createElement("span");
      label.classList.add("dg-sort-label");
      this.#appendDeclarativeHeaderContent(label, column);
      if (!label.childNodes.length) {
        label.textContent = column.title ?? "";
      }
      const indicator = document.createElement("span");
      indicator.classList.add("dg-sort-indicator");
      indicator.setAttribute("aria-hidden", "true");
      button.append(label, indicator);
      th.appendChild(button);
    } else {
      this.#appendDeclarativeHeaderContent(th, column);
      if (!th.childNodes.length) {
        th.textContent = column.title ?? "";
      }
    }
  }
  #appendDeclarativeHeaderContent(target, column) {
    const content = declarativeHeaderContent(column);
    if (!content?.length) {
      return;
    }
    for (const node of content) {
      target.appendChild(node.cloneNode(true));
    }
  }
  createColumnFilters(thead) {
    let idx = 0;
    const tr = document.createElement("tr");
    tr.setAttribute("class", "dg-head-filters");
    const controls = this.options.filterable && !this.hasFilterPanel();
    if (!controls) {
      tr.setAttribute("hidden", "");
    }
    const headerThs = Array.from(thead?.querySelectorAll("tr.dg-head-columns th") ?? []);
    this.log("createColumnFilters - columns", this.getColumns());
    for (const column of this.getColumns()) {
      if (column.attr) {
        continue;
      }
      const relatedTh = headerThs[idx];
      if (!relatedTh) {
        console.warn("Related th not found", idx);
        continue;
      }
      const th = this.#createColumnCell("th", column);
      if (controls && this.isColumnFilterable(column)) {
        th.classList.add("dg-filter-cell");
        const ctx = { grid: this, column };
        if (column.renderFilterCell) {
          column.renderFilterCell(th, ctx);
        } else {
          this.renderDefaultFilterCell(th, column, relatedTh);
        }
      }
      if (isColumnHidden(column)) {
        th.setAttribute("hidden", "");
      }
      tr.appendChild(th);
      idx++;
    }
    const oldRow = thead?.querySelector("tr.dg-head-filters");
    if (oldRow) {
      this.#cancelTextInputs(oldRow);
    }
    if (thead && oldRow) {
      thead.replaceChild(tr, oldRow);
      releasePopovers(this);
    } else if (thead && !tr.parentNode) {
      thead.appendChild(tr);
    }
    this.#registerFilterInputs(tr);
  }
  #registerFilterInputs(tr) {
    for (const el of tr.querySelectorAll(this.#filterSelector)) {
      if (/select/i.test(el.tagName) || el.classList.contains("dg-multiselect")) {
        continue;
      }
      const input = el;
      textInputState.set(input, {
        composing: false,
        apply: debounce(() => this.#commitFilterControl(input), this.options.filterDelay)
      });
    }
  }
  renderDefaultFilterCell(th, column, relatedTh) {
    th.appendChild(this.#prepareFilterControl(this.createFilterElement(column, relatedTh), column));
  }
  #prepareFilterControl(filter, column) {
    const filterState = column.field ? this.#query.filters?.[column.field] : undefined;
    if (filterState) {
      this.#writeFilterControl(filter, filterState);
    }
    if (filter instanceof HTMLDivElement) {
      return filter;
    }
    const field = document.createElement("span");
    field.className = filter instanceof HTMLSelectElement ? "dg-select-field" : "dg-text-field";
    field.appendChild(filter);
    return field;
  }
  #writeFilterControl(filter, filterState) {
    const mode = filter.dataset.filterMode ?? "";
    if (mode === "multi") {
      setMultiSelectValues(filter, Array.isArray(filterState.value) ? filterState.value : []);
      return;
    }
    filter.value = filterControlText(mode, filter.dataset.percent === "true", filterState);
  }
  createFilterElement(column, relatedTh) {
    const type = getColumnFilterType(column);
    if (type === "select" && column.filterMultiple && supportsPopover()) {
      return createMultiSelect(this, column, this.getFilterOptions(column), relatedTh);
    }
    const isSelect = type === "select" || type === "boolean";
    const filter = isSelect ? this.#createSelectFilter(column, type) : this.#configureTextFilter(document.createElement("input"), column, type);
    filter.classList.add("dg-filter");
    filter.classList.add("dg-filter-control");
    filter.classList.add("dg-skin");
    filter.dataset.filterMode = type;
    if (isPercentColumn(column)) {
      filter.dataset.percent = "true";
    }
    filter.dataset.name = column.field ?? "";
    filter.id = randstr("dg-filter-");
    filter.setAttribute("aria-labelledby", relatedTh.getAttribute("id") ?? "");
    return filter;
  }
  #createSelectFilter(column, type) {
    const filter = document.createElement("select");
    if (type === "boolean") {
      filter.dataset.align = "start";
      const first = getFirstFilterOption(column, this.defaultColumn);
      const options = [
        first,
        { value: "true", text: this.labels?.booleanTrue ?? "Yes" },
        { value: "false", text: this.labels?.booleanFalse ?? "No" }
      ];
      for (const option of options) {
        addSelectOption(filter, String(option.value), option.text);
      }
    } else {
      for (const option of this.getFilterOptions(column)) {
        addSelectOption(filter, String(option.value), option.text);
      }
    }
    return filter;
  }
  #configureTextFilter(input, column, type) {
    input.type = "text";
    input.inputMode = type === "number" ? "decimal" : "search";
    input.autocomplete = "off";
    if (column.filterPlaceholder === undefined || column.filterPlaceholder === null) {
      if (type === "date") {
        input.placeholder = "YYYY-MM-DD";
      } else if (isPercentColumn(column)) {
        input.placeholder = "%";
      } else {
        input.placeholder = this.labels.filterColumn;
        input.dataset.placeholderKind = "generic";
      }
    } else {
      input.placeholder = column.filterPlaceholder;
    }
    input.spellcheck = false;
    return input;
  }
  getFilterOptions(column) {
    const field = column.field;
    const firstFilterOption = getFirstFilterOption(column, this.defaultColumn);
    if (Array.isArray(column.filterList)) {
      const hasEmptyOption = column.filterList.some((option) => `${option.value}` === "");
      return hasEmptyOption ? column.filterList : [firstFilterOption, ...column.filterList];
    }
    const metaOptions = field ? this.meta?.filters?.[field] : undefined;
    if (Array.isArray(metaOptions)) {
      return [firstFilterOption, ...metaOptions];
    }
    if (this.dataSource instanceof ArrayDataSource) {
      const labels = new Map;
      for (const row of this.dataSource.rows ?? []) {
        if (!field) {
          continue;
        }
        const v = row[field];
        if (v === undefined || v === null || v === "") {
          continue;
        }
        const key = String(v);
        if (labels.has(key)) {
          continue;
        }
        const meta = declarativeCells(row)?.[field];
        const text = meta?.label || v;
        labels.set(key, { value: v, text });
      }
      const options = [...labels.values()].map(({ value, text }) => ({ value, text })).sort((a, b) => String(a.text).localeCompare(String(b.text), undefined, { sensitivity: "base", numeric: true }));
      return [firstFilterOption, ...options];
    }
    return [firstFilterOption];
  }
  renderBody() {
    this.log("render body");
    this.#ensureColumnProjection();
    this.runPlugins("beforeRender");
    const tbody = document.createElement("tbody");
    const prev = this.tbody;
    const message = prev?.getAttribute("data-empty-message") ?? "";
    for (let rowIndex = 0;rowIndex < this.rows.length; rowIndex++) {
      tbody.appendChild(this.#renderDataRow(this.rows[rowIndex], rowIndex));
    }
    if (this.hasDataError) {
      const { row, cell } = createSpanningRow(this, { className: "dg-error-row" });
      cell.textContent = message || this.labels.networkError;
      tbody.appendChild(row);
    } else if (this.rows.length === 0) {
      const { row, cell } = createSpanningRow(this, { className: "dg-empty-row" });
      cell.textContent = this.noData;
      tbody.appendChild(row);
    }
    tbody.setAttribute("data-empty-message", message);
    if (prev) {
      this.table?.replaceChild(tbody, prev);
    } else {
      this.table?.appendChild(tbody);
    }
    this.#renderedCount = this.hasDataError || !this.rows.length ? null : this.rows.length;
    this.#finishBodyRender();
  }
  #finishBodyRender(appended = false) {
    this.paginate();
    this.#renderAggregates();
    this.runPlugins("afterRender", "body");
    this.queueFrozenSync();
    if (appended || this.hasDataError || this.rows.length) {
      this.removeAttribute("data-empty");
    } else {
      this.setAttribute("data-empty", "");
    }
    this.#syncScrollTabStop();
    dispatch(this, "bodyRendered");
  }
  #renderAggregates() {
    const table = this.table;
    if (!table)
      return;
    const aggregates = this.meta?.aggregates;
    const columns = this.getColumns().filter((column) => !column.attr);
    const summaries = new Set(columns.filter(isSummaryColumn));
    if (this.hasDataError || !aggregates || typeof aggregates !== "object" || Array.isArray(aggregates) || !summaries.size) {
      table.tFoot?.remove();
      return;
    }
    const headers = new Map([...this.headerRow?.cells ?? []].map((cell) => [cell.dataset.columnId, cell.id]));
    const footer = document.createElement("tfoot");
    const row = footer.insertRow();
    for (const column of columns) {
      const cell = this.#createColumnCell("td", column);
      const headerId = headers.get(this.getColumnId(column));
      if (headerId)
        cell.setAttribute("headers", headerId);
      delete cell.dataset.format;
      if (summaries.has(column)) {
        cell.dataset.format = "number";
        const field = column.field;
        const value = Object.hasOwn(aggregates, field) ? aggregates[field] : null;
        cell.textContent = typeof value === "number" && Number.isFinite(value) ? formatValue(value, "number", column.format === "number" ? column.formatOptions : undefined, {
          grid: this,
          column
        }) : "—";
      }
      row.appendChild(cell);
    }
    if (table.tFoot)
      table.replaceChild(footer, table.tFoot);
    else
      table.appendChild(footer);
    this.#syncAggregateVisibility();
  }
  #renderDataRow(item, rowIndex) {
    const tr = document.createElement("tr");
    tr.classList.add("dg-data-row");
    tr.dataset.rowIndex = String(rowIndex);
    if (this.options.rowClick === "select" && this.options.selectable) {
      tr.classList.add("dg-clickable-row");
    }
    for (const column of this.getColumns()) {
      if (!column) {
        console.error("Empty column found!", this.getColumns());
        continue;
      }
      const field = column.field;
      if (column.attr) {
        if (field && item[field] != null) {
          if (column.attr === "class") {
            const classes = String(item[field] ?? "").trim();
            if (classes) {
              tr.classList.add(...classes.split(/\s+/));
            }
          } else {
            tr.setAttribute(column.attr, item[field]);
          }
        }
        continue;
      }
      const td = this.#createColumnCell("td", column);
      if (column.wrap ?? this.options.wrap) {
        td.classList.add("dg-wrap");
      }
      td.setAttribute("data-name", column.title ?? "");
      if (column.editable) {
        td.classList.add("dg-editable-col");
        td.dataset.field = field ?? "";
        td.dataset.rowIndex = `${rowIndex}`;
      }
      const ctx = {
        grid: this,
        column,
        row: item,
        rowIndex,
        value: field ? item[field] : undefined,
        tr
      };
      const cellClass = typeof column.cellClass === "function" ? column.cellClass(ctx) : column.cellClass;
      const classes = String(cellClass ?? "").trim();
      if (classes) {
        td.classList.add(...classes.split(/\s+/));
      }
      if (column.renderCell) {
        applyContent(td, column.renderCell(ctx));
      } else {
        this.renderDefaultCell(td, ctx);
      }
      tr.appendChild(td);
    }
    dispatch(this, "rowRendered", { rowData: item, tr });
    return tr;
  }
  #collectCellTemplates() {
    const { templates, rejected, duplicates } = collectCellTemplates(this);
    this.#cellTemplates = templates;
    for (const { field, template } of rejected) {
      if (this.#warnedTemplates.has(template)) {
        continue;
      }
      this.#warnedTemplates.add(template);
      console.warn(`data-grid: ignoring unsafe template[data-cell="${field}"]`);
    }
    for (const field of duplicates) {
      if (this.#warnedDuplicateTemplates.has(field)) {
        continue;
      }
      this.#warnedDuplicateTemplates.add(field);
      this.log(`duplicate template for "${field}"; the last one wins`);
    }
  }
  #warnUnmatchedCellTemplates() {
    if (!this.#columns.length) {
      return;
    }
    const fields = new Set;
    for (const column of this.#columns) {
      if (column.field && !column.attr && !column.virtual) {
        fields.add(column.field);
      }
    }
    for (const field of this.#cellTemplates.keys()) {
      if (fields.has(field) || this.#warnedUnmatchedTemplates.has(field)) {
        continue;
      }
      this.#warnedUnmatchedTemplates.add(field);
      console.warn(`data-grid: no column found for template[data-cell="${field}"]`);
    }
  }
  renderDefaultCell(td, ctx) {
    const { column, row: item } = ctx;
    const field = column.field;
    if (!field || !item) {
      return;
    }
    const template = this.#cellTemplates.get(field);
    if (template) {
      applyCellTemplate(td, template, item[field]);
      return;
    }
    const value = item[field] ?? "";
    const meta = declarativeCells(item)?.[field];
    if (meta?.content.length && Object.is(value, meta.value)) {
      const fragment = document.createDocumentFragment();
      for (const node of meta.content) {
        fragment.appendChild(node.cloneNode(true));
      }
      applyContent(td, fragment);
      return;
    }
    const transformed = transformValue(value, column.transform, ctx);
    if (column.format) {
      applyContent(td, formatValue(transformed, column.format, column.formatOptions, ctx));
    } else {
      td.textContent = transformed;
    }
  }
  paginate() {
    this.log("paginate");
    const footer = this.footerEl;
    if (!footer)
      return;
    this.renderFooter();
    this.classList.toggle("dg-pager-more", this.options.pager === "more");
    if (this.options.pager === "more") {
      this.pages = this.totalPages();
      this.updateMetaLabel();
      this.#updateMoreButton();
      return;
    }
    this.pages = this.totalPages();
    if (this.btnFirst)
      this.btnFirst.disabled = this.#query.page <= 1;
    if (this.btnPrev)
      this.btnPrev.disabled = this.#query.page <= 1;
    if (this.btnNext)
      this.btnNext.disabled = this.#query.page >= this.pages;
    if (this.btnLast)
      this.btnLast.disabled = this.#query.page >= this.pages;
    this.updateMetaLabel();
    this.updatePageStatus();
  }
  totalPages() {
    if (this.total == null) {
      return 1;
    }
    return Math.max(1, Math.ceil(this.total / (this.#query.pageSize || 1)));
  }
  #syncPageInput() {
    if (!this.inputPage)
      return;
    this.pages = this.totalPages();
    this.inputPage.max = `${this.pages}`;
    this.inputPage.value = `${this.#query.page}`;
    this.inputPage.style.setProperty("--dg-page-digits", `${String(this.pages).length}`);
    this.inputPage.disabled = this.pages < 2;
    this.updatePageStatus();
  }
}
var data_grid_default = DataGrid;

// src/core/base-plugin.js
class BasePlugin {
  constructor(grid) {
    this.grid = grid;
  }
  connected() {}
  disconnected() {}
  extendColumns(columns) {}
  beforeRender() {}
  afterRender(context) {}
  updateLabels() {}
  responsiveChanged(enabled) {}
  saveStateChanged(enabled) {}
  handleEvent(event) {
    const handler = this[`on${event.type}`];
    if (typeof handler === "function") {
      handler.call(this, event);
    }
  }
}
var base_plugin_default = BasePlugin;

// src/plugins/column-resizer.js
var RESIZE_EVENTS = ["pointerdown", "click"];

class ColumnResizer extends base_plugin_default {
  constructor(grid) {
    super(grid);
    this._resizeController = null;
  }
  connected() {
    on(this.grid, RESIZE_EVENTS, this);
  }
  disconnected() {
    off(this.grid, RESIZE_EVENTS, this);
    this._resizeController?.abort();
    this._resizeController = null;
  }
  beforeRender() {
    if (!this.grid.options.resizable) {
      this._resizeController?.abort();
      this._resizeController = null;
    }
  }
  afterRender(context) {
    if (context !== "table" || !this.grid.options.resizable) {
      return;
    }
    this.renderResizer(this.grid.labels.resizeColumn);
  }
  updateLabels() {
    const resizeLabel = this.grid.labels.resizeColumn;
    const resizers = this.grid.querySelectorAll(".dg-resizer");
    for (const resizer of resizers) {
      resizer.ariaLabel = resizeLabel;
    }
  }
  renderResizer(resizeLabel) {
    const cols = this.grid.querySelectorAll("thead tr.dg-head-columns th");
    for (const col of cols) {
      if (col.classList.contains("dg-not-resizable")) {
        continue;
      }
      const resizer = document.createElement("div");
      resizer.classList.add("dg-resizer");
      resizer.ariaLabel = resizeLabel;
      col.appendChild(resizer);
    }
  }
  onclick(event) {
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    if (target.closest(".dg-resizer")) {
      event.stopPropagation();
    }
  }
  onpointerdown(event) {
    if (!this.grid.options.resizable) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const resizer = target.closest(".dg-resizer");
    if (!resizer) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const grid = this.grid;
    const table = grid.table;
    const col = resizer.closest("th");
    if (!table || !col) {
      return;
    }
    const currentCols = [
      ...grid.querySelectorAll("thead tr.dg-head-columns th")
    ];
    const visibleCols = currentCols.filter((col) => {
      return !col.hasAttribute("hidden");
    });
    const columnIndex = visibleCols.findIndex((col) => col === resizer.parentNode);
    grid.log("resize column");
    resizer.classList.add("dg-resizer-active");
    col.removeAttribute("draggable");
    col.style.overflow = "visible";
    resizer.style.height = `${table.offsetHeight - 1}px`;
    const startX = event.clientX;
    const startW = col.offsetWidth;
    const minWidth = getColumnMinWidth(col);
    const resizeDirection = grid.getAttribute("dir") === "rtl" ? -1 : 1;
    const initialWidths = visibleCols.map((cell) => cell.getAttribute("width"));
    const flexibleCols = new Set(visibleCols.filter((cell) => {
      const column = grid.getColumns().find((column) => grid.getColumnId(column) === cell.dataset.columnId);
      return !cell.classList.contains("dg-not-resizable") && !column?.virtual && !column?.width;
    }));
    let reservedWidth = 0;
    for (let j = 0;j < visibleCols.length; j++) {
      if (j < columnIndex) {
        reservedWidth += visibleCols[j].offsetWidth;
      } else if (j > columnIndex) {
        reservedWidth += flexibleCols.has(visibleCols[j]) ? getColumnMinWidth(visibleCols[j]) : visibleCols[j].offsetWidth;
      }
    }
    const viewportWidth = grid.scrollEl.clientWidth;
    const maxWidth = viewportWidth > 0 ? Math.max(minWidth, viewportWidth - reservedWidth) : Number.POSITIVE_INFINITY;
    col.setAttribute("width", String(startW));
    for (let j = 0;j < visibleCols.length; j++) {
      if (j > columnIndex && flexibleCols.has(visibleCols[j])) {
        visibleCols[j].removeAttribute("width");
      }
    }
    if (typeof resizer.setPointerCapture === "function") {
      try {
        resizer.setPointerCapture(event.pointerId);
      } catch {}
    }
    this._resizeController?.abort();
    this._resizeController = new AbortController;
    const { signal } = this._resizeController;
    const pointerMoveHandler = (e) => {
      const proposedWidth = startW + (e.clientX - startX) * resizeDirection;
      col.setAttribute("width", String(Math.max(minWidth, Math.min(maxWidth, proposedWidth))));
    };
    const pointerEndHandler = (commit) => () => {
      grid.log(commit ? "resized column" : "resize column cancelled");
      resizer.classList.remove("dg-resizer-active");
      if (grid.options.reorder) {
        col.draggable = true;
      }
      col.style.overflow = "hidden";
      this._resizeController?.abort();
      this._resizeController = null;
      if (!commit) {
        for (const [index, cell] of visibleCols.entries()) {
          const width = initialWidths[index];
          if (width === null) {
            cell.removeAttribute("width");
          } else {
            cell.setAttribute("width", width);
          }
        }
        grid.queueFrozenSync();
        return;
      }
      commitColumnWidth(grid, col, Number(col.getAttribute("width")));
    };
    resizer.addEventListener("pointermove", pointerMoveHandler, { signal });
    resizer.addEventListener("pointerup", pointerEndHandler(true), { signal, once: true });
    resizer.addEventListener("pointercancel", pointerEndHandler(false), { signal, once: true });
  }
}
var column_resizer_default = ColumnResizer;

// src/utils/moveColumn.js
function moveColumn(grid, columnId, targetId) {
  if (!columnId || !targetId || columnId === targetId || columnId.startsWith("$") || targetId.startsWith("$")) {
    return false;
  }
  const cols = grid.options.columns;
  const from = cols.findIndex((c) => grid.getColumnId(c) === columnId);
  const to = cols.findIndex((c) => grid.getColumnId(c) === targetId);
  if (from === -1 || to === -1) {
    return false;
  }
  cols.splice(to, 0, ...cols.splice(from, 1));
  grid.renderTable();
  grid.renderBody();
  dispatch(grid, "columnReordered", { col: columnId, from, to });
  return true;
}

// src/plugins/context-menu.js
var INTERACTIVE = "a[href], button, input, select, textarea, [tabindex], [contenteditable]";

class ContextMenu extends base_plugin_default {
  constructor(grid) {
    super(grid);
    this.menu = null;
    this.columnsMenu = null;
    this.control = null;
    this.columnId = null;
    this.anchor = null;
  }
  connected() {
    if (supportsPopover()) {
      this.grid.addEventListener("contextmenu", this);
      this.grid.addEventListener("click", this);
    }
    this.grid.addEventListener("columnVisibility", this);
  }
  disconnected() {
    this.grid.removeEventListener("contextmenu", this);
    this.grid.removeEventListener("click", this);
    this.grid.removeEventListener("columnVisibility", this);
    this.control?.remove();
    this.control = null;
    this.menu?.remove();
    this.columnsMenu?.remove();
    this.menu = null;
    this.columnsMenu = null;
    this.columnId = null;
    this.anchor = null;
  }
  get enabled() {
    return Boolean(this.grid.options.menu) && supportsPopover();
  }
  #ensureMenus() {
    if (this.menu || !this.grid.isConnected || !supportsPopover()) {
      return this.menu;
    }
    const doc = this.grid.ownerDocument;
    const menu = doc.createElement("ul");
    menu.id = randstr("dg-column-menu-");
    menu.className = "dg-menu dg-column-menu";
    menu.popover = "auto";
    const columnsMenu = doc.createElement("ul");
    columnsMenu.id = randstr("dg-columns-menu-");
    columnsMenu.className = "dg-menu dg-columns-menu";
    columnsMenu.popover = "auto";
    for (const surface of [menu, columnsMenu]) {
      surface.addEventListener("change", this);
      this.grid.appendChild(surface);
    }
    attachPopoverPositioning(this.grid, {
      selector: ".dg-column-menu, .dg-columns-menu",
      placement: "bottom-end",
      distance: 2
    });
    this.menu = menu;
    this.columnsMenu = columnsMenu;
    return menu;
  }
  afterRender(context) {
    if (context !== "table") {
      return;
    }
    if (this.anchor && !this.anchor.isConnected) {
      closePopover(this.menu);
    }
    this.#renderControl();
    if (!this.enabled) {
      closePopover(this.menu);
      closePopover(this.columnsMenu);
      return;
    }
    const menu = this.#ensureMenus();
    if (!menu) {
      return;
    }
    for (const th of this.grid.headerRow?.children ?? []) {
      const column = this.#columnOf(th);
      if (!column || !this.#configuredColumn(this.grid.getColumnId(column)) || !this.#exclusiveActions(column, th).length || th.querySelector(":scope > .dg-column-menu-toggle")) {
        continue;
      }
      const toggle = this.#headerButton(th, column);
      if (!toggle) {
        continue;
      }
      toggle.setAttribute("popovertarget", menu.id);
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-controls", menu.id);
      this.#labelToggle(toggle, column);
      th.classList.add("dg-has-menu");
    }
  }
  #headerButton(th, column) {
    if (column.renderHeaderCell) {
      return null;
    }
    const sort = th.querySelector(":scope > .dg-sort");
    const title = [...th.childNodes].filter((node) => !(node instanceof Element && [...node.classList].some((name) => name.startsWith("dg-"))));
    const interactive = sort ? sort.querySelector(INTERACTIVE) : title.some((node) => node instanceof Element && (node.matches(INTERACTIVE) || node.querySelector(INTERACTIVE)));
    if (interactive) {
      return null;
    }
    if (sort) {
      sort.classList.replace("dg-sort", "dg-column-menu-toggle");
      return sort;
    }
    const doc = this.grid.ownerDocument;
    const button = doc.createElement("button");
    button.type = "button";
    button.className = "dg-column-menu-toggle";
    const label = doc.createElement("span");
    label.className = "dg-sort-label";
    label.append(...title);
    button.appendChild(label);
    th.prepend(button);
    return button;
  }
  #renderControl() {
    const grid = this.grid;
    const columnsMenu = this.enabled && grid.isConnected ? this.#ensureMenus() && this.columnsMenu : null;
    if (!columnsMenu) {
      this.control?.remove();
      this.control = null;
      return;
    }
    if (!this.control?.isConnected) {
      const button = grid.ownerDocument.createElement("button");
      button.type = "button";
      button.className = "dg-columns-toggle";
      button.setAttribute("popovertarget", columnsMenu.id);
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", columnsMenu.id);
      styleControl(grid, button, "action");
      grid.ensureTopbar().querySelector(":scope > .dg-topbar-end")?.appendChild(button);
      this.control = button;
    }
    this.#labelControl();
  }
  #labelControl() {
    const label = this.grid.labels.columns;
    if (this.control) {
      setIconLabel(this.control, label);
    }
    this.columnsMenu?.setAttribute("aria-label", label);
  }
  #choices() {
    const grid = this.grid;
    return grid.options.columns.filter((column) => !column.attr && column.field).map((column) => {
      const title = column.title || column.field || "";
      return {
        id: grid.getColumnId(column),
        column,
        label: isColumnFolded(column) ? grid.formatLabel(grid.labels.columnFolded, { column: title }) : title,
        visible: !column.hidden
      };
    });
  }
  oncolumnVisibility() {
    for (const { id, visible } of this.#choices()) {
      for (const input of this.columnsMenu?.querySelectorAll("input[data-name]") ?? []) {
        if (input.dataset.name === id) {
          input.checked = visible;
        }
      }
    }
  }
  updateLabels() {
    this.#labelControl();
    for (const toggle of this.grid.querySelectorAll(".dg-column-menu-toggle")) {
      const column = this.#columnOf(toggle.closest("th"));
      if (column && this.grid.ownsControl(toggle)) {
        this.#labelToggle(toggle, column);
      }
    }
  }
  #labelToggle(toggle, column) {
    toggle.title = this.grid.formatLabel(this.grid.labels.columnActions, {
      column: column.title || column.field || ""
    });
  }
  #columnOf(th) {
    const id = th?.getAttribute("data-column-id");
    const column = id ? this.grid.getColumnById(id) : null;
    return column && !column.virtual && column.field ? column : null;
  }
  onclick(event) {
    if (!this.enabled) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const toggle = target.closest(".dg-column-menu-toggle");
    if (toggle) {
      const column = this.#columnOf(toggle.closest("th"));
      if (column) {
        this.anchor = toggle;
        if (!this.#renderMenu(this.grid.getColumnId(column))) {
          this.anchor = null;
        }
      }
      return;
    }
    if (target.closest(".dg-columns-toggle")) {
      this.renderColumnsMenu();
      return;
    }
    const item = target.closest(".dg-column-menu button[data-action]");
    if (item && !item.disabled) {
      this.#run(item.dataset.action ?? "");
    }
  }
  oncontextmenu(event) {
    const target = event.target;
    if (!this.enabled || !(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const column = this.#columnOf(target.closest("thead tr.dg-head-columns th"));
    const menu = this.#ensureMenus();
    if (!column || !menu) {
      return;
    }
    const columnId = this.grid.getColumnId(column);
    this.anchor = null;
    if (!this.#renderMenu(columnId)) {
      return;
    }
    event.preventDefault();
    if (!anchorPopover(menu, { x: event.clientX, y: event.clientY })) {
      menu.showPopover();
    }
  }
  #renderMenu(columnId) {
    const grid = this.grid;
    const column = this.#configuredColumn(columnId);
    const menu = this.menu;
    if (!menu || !column) {
      return false;
    }
    this.columnId = columnId;
    const field = column.field ?? "";
    const labels = grid.labels;
    const items = [];
    const add = (action, { pressed, disabled, separated } = {}) => {
      const li = grid.ownerDocument.createElement("li");
      const button = grid.ownerDocument.createElement("button");
      button.type = "button";
      button.dataset.action = action;
      button.textContent = labels[action];
      if (pressed !== undefined) {
        button.setAttribute("aria-pressed", String(pressed));
      }
      button.disabled = Boolean(disabled);
      if (separated && items.length) {
        li.className = "dg-menu-separated";
      }
      li.appendChild(button);
      items.push(li);
      return button;
    };
    const queryColumn = grid.getCol(field) ?? column;
    if (grid.isColumnSortable(queryColumn)) {
      const direction = grid.getColumnSortDirection(field);
      add("sortAscending", { pressed: direction === "asc" });
      add("sortDescending", { pressed: direction === "desc" });
      if (direction) {
        add("clearSort");
      }
    }
    if (grid.isColumnFilterable(queryColumn) && grid.query.filters?.[field] !== undefined) {
      add("clearFilter", { separated: true });
    }
    const th = this.#headerOf(column);
    let separated = true;
    for (const action of th ? this.#exclusiveActions(column, th) : []) {
      add(action, {
        separated,
        disabled: action.startsWith("moveColumn") && !this.#moveTarget(column, action)
      });
      separated = false;
    }
    add("hideColumn", { separated: true, disabled: this.#shownCount() <= 1 });
    menu.replaceChildren(...items);
    return true;
  }
  #configuredColumn(id) {
    const grid = this.grid;
    return grid.options.columns.find((column) => grid.getColumnId(column) === id) ?? null;
  }
  #run(action) {
    const grid = this.grid;
    const column = this.columnId ? this.#configuredColumn(this.columnId) : null;
    if (!column) {
      return;
    }
    const field = column.field ?? "";
    const anchor = this.anchor;
    const doc = grid.ownerDocument;
    const active = doc.activeElement;
    const hadFocus = anchor instanceof HTMLElement && anchor === active || Boolean(this.menu?.contains(active));
    closePopover(this.menu);
    if (action === "sortAscending") {
      grid.sortAsc(field);
    } else if (action === "sortDescending") {
      grid.sortDesc(field);
    } else if (action === "clearSort") {
      grid.sortNone(field);
    } else if (action === "clearFilter") {
      const { [field]: _removed, ...filters } = grid.query.filters ?? {};
      grid.setQuery({ filters });
    } else if (action === "filterColumn") {
      if (grid.showFilters(field, anchor ?? this.#headerOf(column))) {
        return;
      }
    } else if (action === "moveColumnLeft" || action === "moveColumnRight") {
      const target = this.#moveTarget(column, action);
      if (target && moveColumn(grid, grid.getColumnId(column), target)) {
        if (hadFocus) {
          this.#focusColumn(grid.getColumnId(column));
        }
        return;
      }
    } else if (action === "fitColumn") {
      const th = this.#headerOf(column);
      if (th) {
        const width = measureColumnContent(grid, column, getColumnMinWidth(th), grid.scrollEl.clientWidth);
        if (width !== undefined) {
          commitColumnWidth(grid, th, Math.round(width));
        }
      }
    } else if (action === "hideColumn" && this.#shownCount() > 1) {
      const next = this.#nearestToggle(this.#headerOf(column));
      grid.hideColumn(column);
      if (hadFocus) {
        next?.focus();
      }
      return;
    }
    if (hadFocus) {
      if (anchor?.isConnected) {
        anchor.focus();
      } else {
        this.#focusColumn(grid.getColumnId(column));
      }
    }
  }
  #focusColumn(id) {
    const column = this.#configuredColumn(id);
    const th = column ? this.#headerOf(column) : null;
    th?.querySelector(":scope > .dg-column-menu-toggle, :scope > .dg-sort")?.focus();
  }
  #exclusiveActions(column, th) {
    const options = this.grid.options;
    const actions = [];
    if (this.grid.hasFilterPanel() && this.grid.isColumnFilterable(column) && !column.renderFilterCell) {
      actions.push("filterColumn");
    }
    if (options.reorder && !column.virtual) {
      actions.push("moveColumnLeft", "moveColumnRight");
    }
    if (options.resizable && !th.classList.contains("dg-not-resizable")) {
      actions.push("fitColumn");
    }
    return actions;
  }
  #headerOf(column) {
    const id = this.grid.getColumnId(column);
    for (const th of this.grid.headerRow?.children ?? []) {
      if (th.getAttribute("data-column-id") === id) {
        return th;
      }
    }
    return null;
  }
  #moveTarget(column, action) {
    const headers = [...this.grid.headerRow?.children ?? []].filter((th) => !th.hasAttribute("hidden") && this.#columnOf(th));
    const index = headers.findIndex((th) => th.getAttribute("data-column-id") === this.grid.getColumnId(column));
    if (index === -1) {
      return null;
    }
    const rtl = this.grid.getAttribute("dir") === "rtl";
    const step = action === "moveColumnLeft" !== rtl ? -1 : 1;
    return headers[index + step]?.getAttribute("data-column-id") ?? null;
  }
  #shownCount() {
    return this.#choices().filter((choice) => choice.visible).length;
  }
  #nearestToggle(th) {
    if (!th) {
      return null;
    }
    const toggleOf = (cell) => cell && !cell.hasAttribute("hidden") ? cell.querySelector(":scope > .dg-column-menu-toggle") : null;
    for (const step of ["nextElementSibling", "previousElementSibling"]) {
      let cell = th[step];
      while (cell) {
        const toggle = toggleOf(cell);
        if (toggle) {
          return toggle;
        }
        cell = cell[step];
      }
    }
    return null;
  }
  onchange(event) {
    const target = event.target;
    if (!this.enabled || !(target instanceof HTMLInputElement) || !this.grid.ownsControl(target)) {
      return;
    }
    const id = target.dataset.name;
    const column = id ? this.#configuredColumn(id) : null;
    if (!column || !target.closest(".dg-columns-menu")) {
      return;
    }
    const grid = this.grid;
    if (target.checked) {
      grid.showColumn(column);
    } else if (this.#shownCount() <= 1) {
      target.checked = true;
    } else {
      grid.hideColumn(column);
    }
  }
  renderColumnsMenu() {
    const grid = this.grid;
    const menu = this.columnsMenu;
    if (!menu) {
      return;
    }
    menu.setAttribute("aria-label", grid.labels.columns);
    menu.replaceChildren();
    for (const { id, label: text, visible } of this.#choices()) {
      const li = grid.ownerDocument.createElement("li");
      const label = grid.ownerDocument.createElement("label");
      const checkbox = grid.ownerDocument.createElement("input");
      checkbox.type = "checkbox";
      checkbox.dataset.name = id;
      styleControl(grid, checkbox, "check");
      checkbox.checked = visible;
      label.append(checkbox, text);
      li.appendChild(label);
      menu.appendChild(li);
    }
  }
}
var context_menu_default = ContextMenu;

// src/plugins/draggable-headers.js
var DRAG_EVENTS = ["dragstart", "dragover", "drop"];

class DraggableHeaders extends base_plugin_default {
  connected() {
    on(this.grid, DRAG_EVENTS, this);
  }
  disconnected() {
    off(this.grid, DRAG_EVENTS, this);
  }
  afterRender(context) {
    if (context !== "table") {
      return;
    }
    const headers = this.grid.querySelectorAll('thead tr.dg-head-columns th[data-column-id]:not([data-column-id^="$"])');
    for (const th of headers) {
      th.draggable = Boolean(this.grid.options.reorder);
    }
  }
  #draggableHeader(event) {
    if (!this.grid.options.reorder) {
      return null;
    }
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return null;
    }
    return target.closest('thead tr.dg-head-columns th[data-column-id]:not([data-column-id^="$"])');
  }
  ondragstart(event) {
    const th = this.#draggableHeader(event);
    if (!th) {
      return;
    }
    this.grid.log("reorder col");
    const dt = event.dataTransfer;
    if (!dt) {
      return;
    }
    dt.effectAllowed = "move";
    dt.setData("text/plain", th.getAttribute("data-column-id") ?? "");
  }
  ondragover(event) {
    if (!this.#draggableHeader(event)) {
      return;
    }
    event.preventDefault();
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = "move";
    }
  }
  ondrop(event) {
    const target = this.#draggableHeader(event);
    if (!target) {
      return;
    }
    event.stopPropagation();
    const dt = event.dataTransfer;
    if (!dt) {
      return;
    }
    const draggedId = dt.getData("text/plain");
    const targetId = target.getAttribute("data-column-id") ?? "";
    if (!moveColumn(this.grid, draggedId, targetId)) {
      this.grid.log("reordered col stayed the same");
    }
  }
}
var draggable_headers_default = DraggableHeaders;

// src/plugins/selectable-rows.js
var SELECTABLE_CLASS = "dg-selectable";
var SELECT_ALL_CLASS = "dg-select-all";
var SELECTION_EVENTS = ["selectionChange", "change", "click"];

class SelectableRows extends base_plugin_default {
  get isSingleSelect() {
    return this.grid.options.singleSelect;
  }
  get visibleOnly() {
    return this.grid.options.selectVisibleOnly;
  }
  connected() {
    on(this.grid, SELECTION_EVENTS, this);
  }
  disconnected() {
    off(this.grid, SELECTION_EVENTS, this);
  }
  onselectionChange() {
    this.syncSelection();
  }
  onchange(event) {
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const grid = this.grid;
    if (!grid.options.selectable) {
      return;
    }
    const selectAll = target.closest(`.${SELECT_ALL_CLASS}`);
    if (selectAll) {
      if (selectAll.checked) {
        grid.selectAll();
      } else {
        grid.clearSelection();
      }
      return;
    }
    const checkbox = target.closest(`.${SELECTABLE_CLASS} input[type="checkbox"]`);
    if (checkbox) {
      const rowIndex = this.#rowIndex(checkbox);
      if (rowIndex === null) {
        return;
      }
      const row = grid.rows[rowIndex];
      if (row !== undefined) {
        grid.toggleRow(row, rowIndex);
      }
    }
  }
  onclick(event) {
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const grid = this.grid;
    if (!grid.options.selectable) {
      return;
    }
    if (target.closest("label.dg-clickable-cell")) {
      event.stopPropagation();
    }
    const radio = target.closest(`.${SELECTABLE_CLASS} input[type="radio"]`);
    if (!radio) {
      return;
    }
    event.preventDefault();
    const rowIndex = this.#rowIndex(radio);
    if (rowIndex === null) {
      return;
    }
    const row = grid.rows[rowIndex];
    if (row === undefined) {
      return;
    }
    if (grid.isRowSelected(row, rowIndex)) {
      grid.deselectRow(row, rowIndex);
    } else {
      grid.selectRow(row, rowIndex);
    }
  }
  #rowIndex(element) {
    const tr = element.closest("tr");
    if (!tr) {
      return null;
    }
    const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "", 10);
    return Number.isInteger(rowIndex) ? rowIndex : null;
  }
  extendColumns(columns) {
    if (!this.grid.options.selectable) {
      return;
    }
    columns.unshift({
      id: "$selection",
      virtual: true,
      position: "start",
      frozen: "start",
      width: 40,
      sortable: false,
      title: "",
      class: SELECTABLE_CLASS,
      renderHeaderCell: (th) => this.createHeaderCell(th),
      renderFilterCell: () => this.createFilterCell(),
      renderCell: (ctx) => this.createDataCell(ctx)
    });
  }
  afterRender(context) {
    if (context === "body") {
      this.syncSelection();
    } else if (context === "table") {
      this.syncSelectAll();
    }
  }
  updateLabels() {
    if (this.selectAll) {
      this.selectAll.setAttribute("aria-label", this.grid.labels.selectAll);
    }
  }
  syncSelection() {
    const grid = this.grid;
    if (!grid.options.selectable) {
      return;
    }
    const tbody = grid.tbody;
    if (!tbody) {
      return;
    }
    const inputs = Array.from(tbody.querySelectorAll(`.${SELECTABLE_CLASS} input`));
    for (const input of inputs) {
      const tr = input.closest("tr");
      if (!tr) {
        continue;
      }
      const index = Number.parseInt(tr.dataset.rowIndex ?? "", 10);
      const row = grid.rows[index];
      if (row === undefined) {
        continue;
      }
      input.checked = grid.isRowSelected(row, index);
    }
    this.syncSelectAll();
  }
  syncSelectAll() {
    const grid = this.grid;
    if (!this.selectAll || !grid.options.selectable) {
      return;
    }
    let visible = 0;
    let checked = 0;
    const tbody = grid.tbody;
    if (tbody) {
      const inputs = Array.from(tbody.querySelectorAll(`.${SELECTABLE_CLASS} input`));
      for (const input of inputs) {
        if (this.visibleOnly && input.closest("tr[hidden]")) {
          continue;
        }
        visible += 1;
        if (input.checked) {
          checked += 1;
        }
      }
    }
    this.selectAll.indeterminate = checked > 0 && checked < visible;
    this.selectAll.checked = visible > 0 && checked === visible;
  }
  createHeaderCell(th) {
    th.classList.add("dg-not-resizable", "dg-not-sortable");
    this.selectAll = document.createElement("input");
    this.selectAll.type = "checkbox";
    this.selectAll.classList.add(SELECT_ALL_CLASS);
    this.selectAll.setAttribute("aria-label", this.grid.labels.selectAll);
    styleControl(this.grid, this.selectAll, "check");
    const label = document.createElement("label");
    label.hidden = this.isSingleSelect;
    label.classList.add("dg-clickable-cell");
    label.appendChild(this.selectAll);
    th.appendChild(label);
    this.syncSelectAll();
  }
  createFilterCell() {}
  createDataCell({ row, rowIndex }) {
    const grid = this.grid;
    const input = document.createElement("input");
    input.type = this.isSingleSelect ? "radio" : "checkbox";
    input.checked = row ? grid.isRowSelected(row, rowIndex ?? 0) : false;
    input.setAttribute("aria-label", grid.formatLabel(grid.labels.selectRow, { row: grid.getRowLabel(row ?? {}, rowIndex ?? 0) }));
    if (this.isSingleSelect) {
      input.name = `dg-row-select-${grid.id}`;
    }
    styleControl(grid, input, this.isSingleSelect ? "radio" : "check");
    const label = document.createElement("label");
    label.classList.add("dg-clickable-cell");
    label.appendChild(input);
    return label;
  }
}
var selectable_rows_default = SelectableRows;

// src/utils/actionConfirm.js
function resolveActionConfirmation(confirm, fallback, subject, context) {
  if (!confirm) {
    return null;
  }
  if (typeof confirm === "string") {
    return confirm;
  }
  if (typeof confirm === "function") {
    const result = confirm(subject, context);
    if (result === false) {
      return null;
    }
    if (typeof result === "string") {
      return result;
    }
  }
  return fallback;
}

// src/plugins/bulk-actions.js
class BulkActions extends base_plugin_default {
  constructor(grid) {
    super(grid);
    this.bar = null;
    this.countEl = null;
    this.countVisible = null;
    this.countStatus = null;
    this.buttons = null;
    this.layer = null;
    this.observer = null;
    this.loadingObserver = null;
    this.matchingButton = null;
    this.clearButton = null;
    this.lastToggle = null;
    this.staleRows = false;
  }
  connected() {
    const grid = this.grid;
    const bulkActions = grid.options.bulkActions ?? [];
    if (!bulkActions.length) {
      return;
    }
    const bar = document.createElement("div");
    bar.className = "dg-bulk-actions";
    this.bar = bar;
    this.countEl = document.createElement("span");
    this.countEl.className = "dg-selection-count";
    this.countEl.setAttribute("role", "status");
    this.countEl.setAttribute("aria-live", "polite");
    this.countEl.setAttribute("aria-atomic", "true");
    this.countEl.hidden = true;
    this.countVisible = document.createElement("span");
    this.countVisible.setAttribute("aria-hidden", "true");
    this.countStatus = document.createElement("span");
    this.countStatus.className = "dg-visually-hidden";
    this.countEl.append(this.countVisible, this.countStatus);
    bar.appendChild(this.countEl);
    this.buttons = [];
    for (const action of bulkActions) {
      const button = document.createElement("button");
      button.type = "button";
      styleControl(grid, button, "button", action.class);
      button.dataset.action = action.name;
      if (action.intent) {
        button.dataset.intent = action.intent;
      }
      button.textContent = action.label ?? action.name;
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        if (button.disabled) {
          return;
        }
        const selection = grid.getSelectionState();
        const message = resolveActionConfirmation(action.confirm, grid.labels.areYouSure, selection, {
          grid,
          action
        });
        if (message !== null && !window.confirm(message)) {
          return;
        }
        dispatch(grid, "bulkAction", {
          action,
          name: action.name,
          selection,
          query: grid.query,
          trigger: button
        });
      });
      bar.appendChild(button);
      this.buttons.push(button);
    }
    const frame = grid.querySelector(":scope > .dg-frame");
    if (grid.options.bulkActionsDisplay !== "inline" && frame) {
      this.#mountFloating(frame, bar);
    } else if (grid.querySelector("table")) {
      const start = grid.ensureTopbar().querySelector(":scope > .dg-topbar-start");
      start.appendChild(bar);
    } else {
      grid.appendChild(bar);
    }
    grid.addEventListener("selectionChange", this);
    this.render();
  }
  disconnected() {
    this.grid.removeEventListener("selectionChange", this);
    this.grid.removeEventListener("change", this);
    this.grid.removeEventListener("querychange", this);
    this.lastToggle = null;
    this.staleRows = false;
    this.observer?.disconnect();
    this.observer = null;
    this.loadingObserver?.disconnect();
    this.loadingObserver = null;
    this.grid.scrollEl?.style.removeProperty("padding-bottom");
    const frame = this.grid.querySelector(":scope > .dg-frame");
    frame?.style.removeProperty("margin-bottom");
    this.grid.classList.remove("dg-bulk-floating");
    this.layer?.remove();
    this.layer = null;
    this.bar?.remove();
  }
  #mountFloating(frame, bar) {
    const grid = this.grid;
    const layer = document.createElement("div");
    layer.className = "dg-bulk-layer";
    layer.hidden = true;
    bar.setAttribute("role", "group");
    const matching = document.createElement("button");
    matching.type = "button";
    matching.className = "dg-select-matching";
    matching.hidden = true;
    matching.addEventListener("click", (event) => {
      event.stopPropagation();
      this.buttons?.find((button) => !button.disabled)?.focus();
      grid.selectAllMatching();
    });
    this.countEl?.after(matching, separator());
    this.matchingButton = matching;
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "dg-clear-selection";
    clear.addEventListener("click", (event) => {
      event.stopPropagation();
      grid.clearSelection();
    });
    bar.append(separator(), clear);
    this.clearButton = clear;
    bar.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        event.stopPropagation();
        grid.clearSelection();
      }
    });
    grid.addEventListener("change", this);
    grid.addEventListener("querychange", this);
    this.loadingObserver = new MutationObserver(() => this.render());
    this.loadingObserver.observe(grid, { attributes: true, attributeFilter: ["data-loading"] });
    layer.appendChild(bar);
    frame.after(layer);
    this.grid.classList.add("dg-bulk-floating");
    this.layer = layer;
    const footer = this.grid.footerEl;
    this.observer = new ResizeObserver(() => this.#syncFloating());
    this.observer.observe(layer);
    if (footer) {
      this.observer.observe(footer);
    }
  }
  #syncFloating() {
    const layer = this.layer;
    const bar = this.bar;
    const grid = this.grid;
    const frame = grid.querySelector(":scope > .dg-frame");
    const scroll = grid.scrollEl;
    if (!layer || !bar || !frame || !scroll) {
      return;
    }
    scroll.style.removeProperty("padding-bottom");
    frame.style.removeProperty("margin-bottom");
    if (layer.hidden) {
      layer.style.removeProperty("margin-bottom");
      return;
    }
    const barRect = bar.getBoundingClientRect();
    const frameBottom = frame.getBoundingClientRect().bottom;
    const footer = grid.footerEl;
    const footerRect = footer && !footer.hidden ? footer.getBoundingClientRect() : null;
    const gap = 12;
    if (footer && footerRect && this.#fitsFooter(footer, barRect, gap)) {
      const lift = 8;
      const rise = barRect.height + lift - footerRect.height;
      const cell = scroll.querySelector("tbody td");
      const room = cell ? Number.parseFloat(getComputedStyle(cell).paddingBottom) || 0 : 0;
      layer.style.setProperty("margin-bottom", `${frameBottom - footerRect.bottom + lift}px`);
      if (rise > room) {
        scroll.style.setProperty("padding-bottom", `${rise}px`);
      }
      return;
    }
    layer.style.setProperty("margin-bottom", "0px");
    frame.style.setProperty("margin-bottom", `${barRect.height + 8}px`);
  }
  #fitsFooter(footer, barRect, gap) {
    const start = barRect.left - gap;
    const end = barRect.right + gap;
    for (const el of footer.querySelectorAll("*")) {
      const leaf = el.matches("button, input, select, textarea") || [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (!leaf) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width && rect.right > start && rect.left < end) {
        return false;
      }
    }
    return true;
  }
  onselectionChange() {
    this.render();
  }
  onquerychange() {
    this.staleRows = true;
    this.render();
  }
  onchange(event) {
    const target = event.target;
    if (target instanceof HTMLInputElement && target.closest("tbody .dg-selectable")) {
      this.lastToggle = target;
    }
  }
  #focusReturn() {
    const grid = this.grid;
    const scroll = grid.scrollEl?.getBoundingClientRect();
    const top = Math.max(0, scroll?.top ?? 0);
    const bottom = Math.min(window.innerHeight, scroll?.bottom ?? window.innerHeight);
    const headerBottom = grid.querySelector("thead")?.getBoundingClientRect().bottom ?? top;
    for (const target of [this.lastToggle, grid.querySelector(".dg-select-all")]) {
      if (!(target instanceof HTMLElement) || !grid.contains(target) || target.matches(":disabled")) {
        continue;
      }
      const rect = target.getBoundingClientRect();
      const visibleTop = target.closest("tbody") ? Math.max(top, headerBottom) : top;
      if (rect.width && rect.top >= visibleTop && rect.bottom <= bottom) {
        return target;
      }
    }
    return grid.scrollEl;
  }
  afterRender(context) {
    if (context === "body") {
      this.staleRows = false;
      this.render();
    }
  }
  updateLabels() {
    this.render();
  }
  render() {
    if (!this.bar || !this.countEl || !this.buttons?.length) {
      return;
    }
    const grid = this.grid;
    const labels = grid.labels;
    const selection = grid.getSelectionState();
    const count = selection.mode === "all" ? grid.total == null ? null : Math.max(0, grid.total - selection.except.size) : selection.ids.size;
    if (this.layer && count === 0 && this.bar.contains(document.activeElement)) {
      this.#focusReturn()?.focus({ preventScroll: true });
    }
    for (const button of this.buttons) {
      button.disabled = count === 0;
    }
    if (!this.layer) {
      this.countEl.hidden = count === null || count === 0;
      if (this.countVisible && this.countStatus) {
        this.countVisible.textContent = count === null ? "" : `${count}`;
        this.countStatus.textContent = count === null ? "" : grid.formatLabel(labels.selectedCount, { count });
      }
      return;
    }
    this.countEl.hidden = false;
    if (this.countVisible && this.countStatus) {
      const allLabel = selection.except.size ? grid.formatLabel(labels.allSelectedExcept, { count: selection.except.size }) : labels.allSelected;
      this.countVisible.textContent = count === null ? allLabel : `${count}`;
      this.countStatus.textContent = count === null ? allLabel : grid.formatLabel(labels.selectedCount, { count });
    }
    this.bar.setAttribute("aria-label", labels.selectionActions);
    if (this.clearButton) {
      this.clearButton.setAttribute("aria-label", labels.clearSelection);
      this.clearButton.title = labels.clearSelection;
    }
    if (this.matchingButton) {
      const rows = grid.rows;
      const pageSelected = grid.options.selectMatching && !this.staleRows && !grid.loading && selection.mode !== "all" && !grid.options.singleSelect && rows.length > 0 && rows.every((row, index) => grid.isRowSelected(row, index));
      const more = grid.total == null || grid.total > selection.ids.size;
      this.matchingButton.hidden = !(pageSelected && more);
      this.matchingButton.textContent = grid.total == null ? labels.selectAllMatching : grid.formatLabel(labels.selectAllResults, { total: grid.total });
    }
    this.layer.hidden = count === 0;
    this.#syncFloating();
  }
}
function separator() {
  const span = document.createElement("span");
  span.className = "dg-bulk-separator";
  span.setAttribute("aria-hidden", "true");
  return span;
}
var bulk_actions_default = BulkActions;

// src/plugins/fixed-height.js
class FixedHeight extends base_plugin_default {
  afterRender(context) {
    if (context !== "body") {
      return;
    }
    this.createSpacerRow();
    this.updateSpacerRow();
  }
  createSpacerRow() {
    const grid = this.grid;
    const tbody = grid.tbody;
    if (!tbody) {
      return;
    }
    let row = this.spacerRow;
    if (!row) {
      row = createSpanningRow(grid, { className: "dg-spacer-row" }).row;
      row.hidden = true;
      row.setAttribute("aria-hidden", "true");
    }
    tbody.appendChild(row);
  }
  get spacerRow() {
    return this.grid.tbody?.querySelector(":scope > .dg-spacer-row") ?? null;
  }
  updateSpacerRow() {
    const grid = this.grid;
    const spacerRow = this.spacerRow;
    if (!spacerRow) {
      return;
    }
    spacerRow.hidden = true;
    spacerRow.style.removeProperty("height");
    if (grid.total != null && grid.query.pageSize > grid.total) {
      return;
    }
    if (grid.query.page !== grid.totalPages()) {
      return;
    }
    if (!grid.options.autoheight) {
      return;
    }
    const spacerHeight = this.missingPageHeight();
    if (spacerHeight > 0) {
      spacerRow.style.setProperty("height", `${spacerHeight}px`);
      spacerRow.hidden = false;
    }
  }
  missingPageHeight() {
    const rows = [
      ...this.grid.tbody?.querySelectorAll(":scope > tr.dg-data-row:not([hidden])") ?? []
    ];
    const unit = rows[0]?.getBoundingClientRect().height ?? 0;
    if (!unit) {
      return 0;
    }
    let used = 0;
    for (const row of rows) {
      used += row.getBoundingClientRect().height;
    }
    return this.grid.query.pageSize * unit - used;
  }
}
var fixed_height_default = FixedHeight;

// src/plugins/autosize-column.js
class AutosizeColumn extends base_plugin_default {
  afterRender(context) {
    if (context !== "table" && context !== "body") {
      return;
    }
    const grid = this.grid;
    if (!grid.options.autosize) {
      return;
    }
    const availableWidth = grid.scrollEl.clientWidth;
    const colMaxWidth = Math.round(availableWidth / grid.columnsLength(true) * 2);
    const columns = new Map;
    for (const column of grid.getColumns()) {
      columns.set(grid.getColumnId(column), column);
    }
    const ths = grid.querySelectorAll("thead tr.dg-head-columns th[data-column-id]:not([hidden])");
    let totalWidth = 0;
    for (const th of ths) {
      const column = columns.get(th.getAttribute("data-column-id") ?? "");
      if (!column) {
        continue;
      }
      const colAvailableWidth = Math.min(availableWidth - totalWidth, colMaxWidth);
      const w = this.computeSize(th, column, getColumnMinWidth(th), colAvailableWidth);
      totalWidth += Number(w) || 0;
    }
  }
  computeSize(th, column, min, max) {
    const grid = this.grid;
    if (th.hasAttribute("width")) {
      const width = th.getAttribute("width");
      if (width !== null) {
        return Number(width);
      }
    }
    const width = measureColumnContent(grid, column, min, max);
    if (width === undefined) {
      return;
    }
    th.setAttribute("width", String(width));
    return width;
  }
}
var autosize_column_default = AutosizeColumn;

// src/utils/disclosureButton.js
function createDisclosureButton(controlClass) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `dg-disclosure dg-skin ${controlClass}`;
  return button;
}

// src/plugins/responsive-grid.js
var RESPONSIVE_CLASS = "dg-responsive";
var RESPONSIVE_TOGGLE_WIDTH = 40;
var RESTORE_HYSTERESIS = 8;
function sortByPriority(list) {
  return list.sort((a, b) => {
    const v1 = Number.parseInt(a.dataset.responsive ?? "") || 1;
    const v2 = Number.parseInt(b.dataset.responsive ?? "") || 1;
    return v2 - v1;
  });
}

class ResponsiveGrid extends base_plugin_default {
  #lastEntry;
  #lastProcessedWidth;
  #scheduleResize;
  #observer;
  #observerBlocked;
  #unblockTimeout;
  constructor(grid) {
    super(grid);
    this.#observerBlocked = false;
    this.#unblockTimeout = null;
    this.#lastEntry = null;
    this.#lastProcessedWidth = null;
    this.#scheduleResize = null;
    this.#observer = null;
  }
  connected() {
    this.#observe();
    this.grid.addEventListener("columnVisibility", this);
  }
  disconnected() {
    this.#stopObserving();
    this.grid.removeEventListener("columnVisibility", this);
  }
  oncolumnVisibility() {
    if (!this.grid.options.responsive || !this.grid.table) {
      return;
    }
    this.#rebuildDetailsSafely();
    this.#lastProcessedWidth = null;
    this.#scheduleResize?.();
  }
  responsiveChanged(enabled) {
    this.#lastProcessedWidth = null;
    if (enabled) {
      this.#observe();
      return;
    }
    this.#stopObserving();
    for (const column of this.grid.options.columns) {
      column.responsiveHidden = false;
    }
  }
  #observe() {
    if (!this.grid.options.responsive || !this.grid.isConnected || this.#observer) {
      return;
    }
    const scheduleResize = debounce(() => this.resize(), 100);
    this.#scheduleResize = scheduleResize;
    this.#observer = new ResizeObserver((entries) => {
      this.#lastEntry = entries.at(-1) ?? null;
      scheduleResize();
    });
    this.#observer.observe(this.grid.scrollEl);
  }
  #stopObserving() {
    this.#observer?.disconnect();
    this.#observer = null;
    this.#scheduleResize?.cancel();
    this.#scheduleResize = null;
    if (this.#unblockTimeout !== null) {
      clearTimeout(this.#unblockTimeout);
      this.#unblockTimeout = null;
    }
    this.#observerBlocked = false;
    this.#lastEntry = null;
    this.#lastProcessedWidth = null;
  }
  extendColumns(columns) {
    if (!this.grid.options.responsive || !this.grid.options.responsiveToggle || this.#sharesDisclosure()) {
      return;
    }
    columns.unshift({
      id: "$responsive",
      virtual: true,
      position: "start",
      frozen: "start",
      width: 40,
      sortable: false,
      title: "",
      class: `dg-disclosure-cell ${RESPONSIVE_CLASS}-toggle`,
      hidden: !this.#hasHiddenColumns(),
      renderHeaderCell: (th) => th.classList.add("dg-not-resizable", "dg-not-sortable"),
      renderFilterCell: () => {},
      renderCell: (ctx) => this.#createDataCell(ctx)
    });
  }
  #blockObserver() {
    this.#observerBlocked = true;
    if (this.#unblockTimeout) {
      clearTimeout(this.#unblockTimeout);
    }
  }
  #unblockObserver() {
    this.#unblockTimeout = setTimeout(() => {
      this.#unblockTimeout = null;
      this.#observerBlocked = false;
      const entry = this.#lastEntry;
      if (entry) {
        const size = Math.round(this.#entryWidth(entry));
        if (size !== this.#lastProcessedWidth) {
          this.resize();
        }
      }
    }, 200);
  }
  #entryWidth(entry) {
    const contentBoxSize = Array.isArray(entry.contentBoxSize) ? entry.contentBoxSize[0] : entry.contentBoxSize;
    return Math.round(contentBoxSize?.inlineSize ?? entry.contentRect?.width ?? 0);
  }
  #hasHiddenColumns() {
    return this.grid.options.columns.some(isColumnFolded);
  }
  #createDataCell({ row, rowIndex = 0 }) {
    const cell = createDisclosureButton(`${RESPONSIVE_CLASS}-toggle-control`);
    cell.setAttribute("aria-expanded", "false");
    cell.setAttribute("aria-controls", this.#detailId(rowIndex));
    cell.setAttribute("aria-label", this.grid.formatLabel(this.grid.labels.showHiddenColumns, {
      row: this.grid.getRowLabel(row ?? {}, rowIndex)
    }));
    cell.addEventListener("click", this);
    return cell;
  }
  #detailId(rowIndex) {
    return `dg-responsive-detail-${this.grid.id}-${rowIndex}`;
  }
  resize(width) {
    const size = this.#resizeWidth(width);
    if (size === null) {
      return;
    }
    const table = this.grid.table;
    if (!table) {
      return;
    }
    const layout = this.#measureLayout();
    if (!layout) {
      return;
    }
    const changed = this.#fitColumns(layout, size);
    if (changed) {
      this.#rebuildDetailsSafely();
    }
    table.style.visibility = "visible";
  }
  #resizeWidth(width) {
    if (width === undefined && this.#observerBlocked) {
      return null;
    }
    if (!this.grid.table || !this.grid.headerRow) {
      return null;
    }
    const size = width ?? (this.#lastEntry ? this.#entryWidth(this.#lastEntry) : null);
    if (size === null || size === 0) {
      return null;
    }
    if (size === this.#lastProcessedWidth) {
      return null;
    }
    this.#lastProcessedWidth = size;
    return size;
  }
  #measureLayout() {
    const grid = this.grid;
    const headerRow = grid.headerRow;
    if (!headerRow) {
      return null;
    }
    const widths = new Map;
    for (const th of headerRow.querySelectorAll("th")) {
      const el = th;
      widths.set(el, Number.parseInt(el.dataset.preferredWidth ?? "") || Number.parseInt(el.getAttribute("width") ?? "") || Number.parseInt(el.dataset.minWidth ?? "") || Number.parseInt(getComputedStyle(el).minWidth || "") || 0);
    }
    const preferredWidth = (th) => widths.get(th) ?? 0;
    const items = sortByPriority([...headerRow.querySelectorAll("th[field]")].reverse().filter((th) => {
      const column = grid.getCol(th.getAttribute("field") ?? "");
      return column && this.#isEssential(column) === false;
    })).map((th) => {
      return {
        th,
        column: grid.getCol(th.getAttribute("field") ?? "")
      };
    });
    const isColumnHidden = (column) => {
      return Boolean(column && (column.hidden || column.responsiveHidden));
    };
    const fixedWidth = [...headerRow.querySelectorAll("th:not([field])")].filter((th) => {
      return !th.classList.contains(`${RESPONSIVE_CLASS}-toggle`);
    }).reduce((result, th) => {
      return result + preferredWidth(th);
    }, 0);
    const requiredWidth = (visibleItems, withToggle = items.some(({ column }) => column && isColumnFolded(column))) => {
      let total = fixedWidth;
      if (withToggle && grid.options.responsiveToggle && !this.#sharesDisclosure()) {
        total += RESPONSIVE_TOGGLE_WIDTH;
      }
      for (const { th } of visibleItems) {
        total += preferredWidth(th);
      }
      return total;
    };
    const visible = [...headerRow.querySelectorAll("th[field]")].map((th) => {
      return {
        th,
        column: grid.getCol(th.getAttribute("field") ?? "")
      };
    }).filter(({ column }) => !isColumnHidden(column));
    return { items, visible, preferredWidth, requiredWidth, isColumnHidden };
  }
  #fitColumns({ items, visible: initialVisible, preferredWidth, requiredWidth, isColumnHidden }, size) {
    const grid = this.grid;
    let visible = initialVisible;
    let changed = false;
    if (requiredWidth(visible) > size) {
      for (const item of items) {
        if (requiredWidth(visible) <= size) {
          break;
        }
        if (visible.length <= 1) {
          break;
        }
        const { column } = item;
        if (!column?.field || isColumnHidden(column)) {
          continue;
        }
        grid.setColProp(column.field, "responsiveHidden", true);
        visible = visible.filter((c) => c.th !== item.th);
        changed = true;
      }
    } else {
      const restorable = items.filter(({ column }) => column?.responsiveHidden).reverse();
      for (const [index, { th, column }] of restorable.entries()) {
        if (!column?.field) {
          continue;
        }
        const toggleStays = index < restorable.length - 1;
        if (requiredWidth([...visible, { th, column }], toggleStays) > size - RESTORE_HYSTERESIS) {
          break;
        }
        grid.setColProp(column.field, "responsiveHidden", false);
        visible = [...visible, { th, column }];
        changed = true;
      }
    }
    return changed;
  }
  #rebuildDetailsSafely() {
    this.#blockObserver();
    this.#rebuildDetails();
    this.#unblockObserver();
  }
  #dataRows() {
    return Array.from(this.grid.querySelectorAll("tbody > tr.dg-data-row"));
  }
  #isEssential(column) {
    if (!column?.field) {
      return false;
    }
    if (column.responsive === 0 || column.hidden || column.frozen != null) {
      return true;
    }
    if (this.grid.getColumnSortDirection(column.field)) {
      return true;
    }
    if (this.grid.query.filters?.[column.field]) {
      return true;
    }
    return false;
  }
  #canonicalizeRow(tr) {
    let previous = null;
    for (const column of this.grid.getColumns()) {
      if (column.attr) {
        continue;
      }
      const id = this.grid.getColumnId(column);
      const td = [...tr.children].find((cell) => cell.getAttribute("data-column-id") === id);
      if (!td) {
        continue;
      }
      const expected = previous ? previous.nextElementSibling : tr.firstElementChild;
      if (td !== expected) {
        tr.insertBefore(td, expected);
      }
      previous = td;
    }
  }
  #sharesDisclosure() {
    return Boolean(this.grid.options.responsiveToggle) && typeof this.grid.options.rowDetailsAvailable !== "function" && this.#detailsEnabled() && Boolean(this.grid.getPlugin("RowDetails"));
  }
  #detailsEnabled() {
    return typeof this.grid.options.rowDetails === "function" || this.grid.options.detailsDisplay === "dialog";
  }
  #dialogOwnsResponsiveDetails() {
    return this.grid.options.detailsDisplay === "dialog" && typeof this.grid.options.rowDetailsAvailable !== "function" && Boolean(this.grid.getPlugin("RowDetails"));
  }
  followDisclosure(tr, expanded) {
    if (!this.#sharesDisclosure() || this.#dialogOwnsResponsiveDetails()) {
      return;
    }
    this.#blockObserver();
    this.#setRowExpanded(tr, expanded);
    this.#unblockObserver();
  }
  #setToggleIcon(tr, expanded) {
    const control = tr.querySelector(`.${RESPONSIVE_CLASS}-toggle-control`);
    const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "0", 10) || 0;
    const row = this.grid.rows[rowIndex] ?? {};
    if (control) {
      control.setAttribute("aria-expanded", String(expanded));
      control.setAttribute("aria-label", this.grid.formatLabel(expanded ? this.grid.labels.hideHiddenColumns : this.grid.labels.showHiddenColumns, {
        row: this.grid.getRowLabel(row, rowIndex)
      }));
      control.classList.toggle(`${RESPONSIVE_CLASS}-toggle-control-open`, expanded);
    }
  }
  #setRowExpanded(tr, expanded) {
    tr.dataset.responsiveExpanded = String(expanded);
    const childRow = tr.nextElementSibling;
    const hasChildRow = childRow?.classList.contains(`${RESPONSIVE_CLASS}-child-row`);
    if (expanded) {
      if (hasChildRow) {
        return;
      }
      const hiddenCols = tr.querySelectorAll(`.${RESPONSIVE_CLASS}-hidden`);
      if (!hiddenCols.length) {
        return;
      }
      this.#canonicalizeRow(tr);
      tr.classList.add(`${RESPONSIVE_CLASS}-expanded`);
      const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "0", 10) || 0;
      const { row: detailRow, cell: detailTd } = createSpanningRow(this.grid, {
        id: this.#detailId(rowIndex),
        className: `${RESPONSIVE_CLASS}-child-row`
      });
      tr.after(detailRow);
      const childTable = document.createElement("table");
      detailTd.appendChild(childTable);
      childTable.classList.add(`${RESPONSIVE_CLASS}-table`);
      for (const col of tr.querySelectorAll(`.${RESPONSIVE_CLASS}-hidden`)) {
        const childTableRow = document.createElement("tr");
        const labelCol = document.createElement("th");
        labelCol.textContent = col.dataset.name ?? "";
        childTableRow.append(labelCol, col);
        childTable.appendChild(childTableRow);
        col.removeAttribute("hidden");
      }
      this.#setToggleIcon(tr, true);
      return;
    }
    if (childRow && hasChildRow) {
      this.#restoreChildRow(tr, childRow);
    }
    tr.classList.remove(`${RESPONSIVE_CLASS}-expanded`);
    this.#setToggleIcon(tr, false);
  }
  #restoreChildRow(tr, childRow) {
    for (const col of childRow.querySelectorAll(`:scope > td > table.${RESPONSIVE_CLASS}-table > tr > td[data-column-id]`)) {
      tr.appendChild(col);
      col.setAttribute("hidden", "");
    }
    childRow.remove();
    this.#canonicalizeRow(tr);
  }
  #restoreDetails() {
    for (const childRow of this.grid.querySelectorAll(`tbody tr.${RESPONSIVE_CLASS}-child-row`)) {
      const tr = childRow.previousElementSibling;
      if (tr) {
        this.#restoreChildRow(tr, childRow);
        tr.classList.remove(`${RESPONSIVE_CLASS}-expanded`);
      } else {
        childRow.remove();
      }
    }
  }
  #rebuildDetails() {
    this.#restoreDetails();
    this.grid.syncColumnVisibility();
    if (!this.#hasHiddenColumns()) {
      return;
    }
    this.#seedRows();
  }
  #seedRows() {
    if (this.#dialogOwnsResponsiveDetails()) {
      return;
    }
    for (const tr of this.#dataRows()) {
      let expanded = tr.dataset.responsiveExpanded;
      if (expanded === undefined) {
        expanded = String(this.grid.options.responsiveStartOpen);
        tr.dataset.responsiveExpanded = expanded;
      }
      if (expanded === "true") {
        this.#setRowExpanded(tr, true);
      }
    }
  }
  updateLabels() {
    for (const tr of this.#dataRows()) {
      this.#setToggleIcon(tr, tr.dataset.responsiveExpanded === "true");
    }
  }
  afterRender(context) {
    if (context !== "body" || this.#dialogOwnsResponsiveDetails()) {
      return;
    }
    if (!this.grid.options.responsiveStartOpen || !this.#hasHiddenColumns()) {
      return;
    }
    this.#seedRows();
  }
  onclick(ev) {
    ev.stopPropagation();
    const cell = ev.currentTarget;
    const tr = cell.closest("tr");
    if (!tr) {
      return;
    }
    this.#blockObserver();
    this.#setRowExpanded(tr, tr.dataset.responsiveExpanded !== "true");
    this.#unblockObserver();
  }
}
var responsive_grid_default = ResponsiveGrid;

// src/utils/interpolate.js
function interpolate(str, data) {
  return str.replace(/\{([^}]+)?\}/g, ($1, $2) => encodeURIComponent(String(data[$2] ?? "")));
}

// src/plugins/row-actions.js
var COLLAPSED_ACTIONS_WIDTH = 48;
var INLINE_ACTION_WIDTH = 64;
var INLINE_ACTION_GAP = 4;
var ACTIONS_CELL_PADDING = 16;
function normalizeActionHref(value) {
  if (value === null || value === undefined) {
    return null;
  }
  return isSafeUrl(value) ? String(value) : null;
}
function inlineActionsWidth(count) {
  if (count <= 0) {
    return COLLAPSED_ACTIONS_WIDTH;
  }
  return ACTIONS_CELL_PADDING + count * INLINE_ACTION_WIDTH + (count - 1) * INLINE_ACTION_GAP;
}

class RowActions extends base_plugin_default {
  #widthObserver;
  #widthFrame;
  #renderedDefinitions;
  constructor(grid) {
    super(grid);
    this.#renderedDefinitions = null;
    this.#widthFrame = null;
    this.#widthObserver = null;
    this.menu = null;
    this.activeInvoker = null;
  }
  #ensureMenu() {
    if (this.menu || !this.grid.isConnected || !supportsPopover()) {
      return this.menu;
    }
    const menu = this.grid.ownerDocument.createElement("ul");
    menu.id = randstr("dg-actions-menu-");
    menu.className = "dg-menu dg-actions-menu";
    menu.popover = "auto";
    this.grid.appendChild(menu);
    this.menu = menu;
    this.grid.addEventListener("click", this);
    attachPopoverPositioning(this.grid, { selector: ".dg-actions-menu", placement: "bottom-end" });
    return menu;
  }
  disconnected() {
    this.#widthObserver?.disconnect();
    this.#widthObserver = null;
    if (this.#widthFrame !== null) {
      cancelAnimationFrame(this.#widthFrame);
      this.#widthFrame = null;
    }
    this.grid.removeEventListener("click", this);
    this.menu?.remove();
    this.menu = null;
    this.activeInvoker = null;
  }
  onclick(event) {
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    const toggle = target.closest(".dg-actions-toggle");
    if (!toggle) {
      return;
    }
    const tr = toggle.closest("tr.dg-data-row");
    if (!tr) {
      return;
    }
    const rowIndex = Number(tr.dataset.rowIndex);
    const row = this.grid.rows[rowIndex];
    if (!row) {
      return;
    }
    this.activeInvoker = toggle;
    this.renderActionMenu(row, rowIndex);
  }
  hasActions() {
    const grid = this.grid;
    return grid.options.actions.length > 0 || grid.options.rowActions;
  }
  extendColumns(columns) {
    if (!this.hasActions()) {
      return;
    }
    columns.push({
      id: "$actions",
      virtual: true,
      position: "end",
      align: "end",
      sortable: false,
      title: "",
      width: COLLAPSED_ACTIONS_WIDTH,
      minWidth: COLLAPSED_ACTIONS_WIDTH,
      class: "dg-actions",
      renderHeaderCell: (th) => th.classList.add("dg-not-sortable", "dg-not-resizable"),
      renderFilterCell: () => {},
      renderCell: (ctx) => this.makeActionRow(ctx)
    });
  }
  #visibleActions(row, rowIndex) {
    const grid = this.grid;
    const rowKey = grid.resolveRowKey(row, rowIndex);
    return grid.getActionsForRow(row).filter((action) => !action.visible || action.visible(row, { grid, action, rowKey }));
  }
  updateLabels() {
    const toggleLabel = this.grid.labels.toggleActions;
    const toggles = this.grid.querySelectorAll(".dg-actions-toggle");
    for (const toggle of toggles) {
      toggle.setAttribute("aria-label", toggleLabel);
      toggle.setAttribute("title", toggleLabel);
    }
  }
  beforeRender() {
    this.menu?.hidePopover?.();
  }
  afterRender() {
    this.#widthObserver?.disconnect();
    if (!this.hasActions()) {
      return;
    }
    const grid = this.grid;
    const column = grid.getColumnById("$actions");
    if (column) {
      for (const cell of this.#bodyCells() ?? []) {
        const tr = cell.parentElement;
        const rowIndex = Number(tr.dataset.rowIndex);
        const row = grid.rows[rowIndex];
        if (row?.$actions === undefined || this.#renderedDefinitions?.get(tr) === grid.meta?.actions) {
          continue;
        }
        if (grid.options.rowClick === "action") {
          tr.classList.remove("dg-clickable-row");
        }
        cell.replaceChildren(this.makeActionRow({ grid, column, row, rowIndex, tr }));
      }
    }
    this.syncCellModes();
    const cells = this.#bodyCells();
    if (!cells?.length || !grid.isConnected) {
      return;
    }
    this.#widthObserver ??= new ResizeObserver(() => this.#queueWidthSync());
    for (const cell of cells) {
      this.#widthObserver.observe(cell);
      for (const control of cell.children) {
        this.#widthObserver.observe(control, { box: "border-box" });
      }
    }
    this.#queueWidthSync();
  }
  syncCellModes() {
    const grid = this.grid;
    const collapse = grid.options.collapseActions;
    let maxCount = 0;
    const rows = grid.rows ?? [];
    for (let rowIndex = 0;rowIndex < rows.length; rowIndex++) {
      const count = this.#visibleActions(rows[rowIndex], rowIndex).length;
      if (count > maxCount) {
        maxCount = count;
      }
    }
    let mode = "dg-actions-inline";
    if (this.menu && (collapse || maxCount > 2)) {
      mode = "dg-actions-more";
    } else if (maxCount > 0 && maxCount <= 2) {
      mode = `dg-actions-${maxCount}`;
    }
    const width = mode === "dg-actions-more" ? COLLAPSED_ACTIONS_WIDTH : inlineActionsWidth(maxCount);
    const cells = grid.querySelectorAll('[data-column-id="$actions"]');
    for (const cell of cells) {
      cell.classList.remove("dg-actions-1", "dg-actions-2", "dg-actions-more", "dg-actions-inline");
      cell.classList.add(mode);
    }
    this.#setWidth(width);
  }
  #bodyCells() {
    return this.grid.tbody?.querySelectorAll(':scope > tr.dg-data-row > td[data-column-id="$actions"]');
  }
  #queueWidthSync() {
    if (this.#widthFrame !== null || !this.grid.isConnected) {
      return;
    }
    this.#widthFrame = requestAnimationFrame(() => {
      this.#widthFrame = null;
      this.#measureWidth();
    });
  }
  #measureWidth() {
    const cells = [...this.#bodyCells() ?? []];
    const hasHostControls = cells.some((cell) => [...cell.children].some((control) => !control.classList.contains("dg-skin")));
    if (!hasHostControls) {
      this.syncCellModes();
      return;
    }
    let width = 0;
    for (const cell of cells) {
      if (!cell.getClientRects().length) {
        continue;
      }
      let contentWidth = 0;
      for (const control of cell.children) {
        const rect = control.getBoundingClientRect();
        if (!rect.width) {
          continue;
        }
        const style = getComputedStyle(control);
        contentWidth += rect.width + (Number.parseFloat(style.marginLeft) || 0) + (Number.parseFloat(style.marginRight) || 0);
      }
      if (!contentWidth) {
        continue;
      }
      const style = getComputedStyle(cell);
      const edges = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((sum, value) => sum + (Number.parseFloat(value) || 0), 0);
      width = Math.max(width, contentWidth + edges);
    }
    if (width) {
      this.#setWidth(Math.max(COLLAPSED_ACTIONS_WIDTH, Math.ceil(width)));
    }
  }
  #setWidth(width) {
    const grid = this.grid;
    const column = grid.getColumnById("$actions");
    if (column) {
      column.width = width;
      column.minWidth = width;
    }
    let changed = false;
    for (const cell of grid.querySelectorAll('[data-column-id="$actions"]')) {
      if (cell.getAttribute("width") === String(width) && cell.style.getPropertyValue("--dg-actions-effective-width") === `${width}px`) {
        continue;
      }
      changed = true;
      cell.style.setProperty("--dg-actions-effective-width", `${width}px`);
      cell.setAttribute("width", String(width));
      if (cell.matches("thead tr.dg-head-columns th")) {
        cell.dataset.minWidth = String(width);
        cell.dataset.preferredWidth = String(width);
      }
    }
    if (changed) {
      grid.queueFrozenSync();
    }
  }
  renderActionMenu(row, rowIndex = this.grid.rows.indexOf(row)) {
    const grid = this.grid;
    const menu = this.menu;
    if (!menu) {
      return;
    }
    menu.replaceChildren();
    for (const action of this.#visibleActions(row, rowIndex)) {
      const li = grid.ownerDocument.createElement("li");
      const el = this.createActionElement(action, row, rowIndex, true);
      li.appendChild(el);
      menu.appendChild(li);
    }
  }
  makeActionRow({ row, tr, grid, rowIndex }) {
    if (tr && row?.$actions !== undefined) {
      this.#renderedDefinitions ??= new WeakMap;
      this.#renderedDefinitions.set(tr, grid.meta?.actions);
    }
    const labels = grid.labels;
    const rowData = row ?? {};
    const index = rowIndex ?? 0;
    const actions = this.#visibleActions(rowData, index);
    const fragment = document.createDocumentFragment();
    if (!actions.length) {
      return fragment;
    }
    const menu = this.#ensureMenu();
    if (menu) {
      const actionsToggle = document.createElement("button");
      actionsToggle.type = "button";
      actionsToggle.classList.add("dg-actions-toggle");
      styleControl(grid, actionsToggle, "action");
      actionsToggle.setAttribute("aria-label", labels.toggleActions);
      actionsToggle.setAttribute("popovertarget", menu.id);
      actionsToggle.title = labels.toggleActions;
      fragment.appendChild(actionsToggle);
    }
    let defaultApplied = false;
    const rowKey = grid.resolveRowKey(rowData, index);
    for (const action of actions) {
      const el = this.createActionElement(action, rowData, index);
      fragment.appendChild(el);
      if (action.default) {
        if (defaultApplied) {
          grid.log(`multiple default actions for row ${rowKey}, using the first one`);
        } else {
          defaultApplied = true;
          el.dataset.dgDefaultAction = "";
          if (grid.options.rowClick === "action" && tr && el.getAttribute("aria-disabled") !== "true") {
            tr.classList.add("dg-clickable-row");
          }
        }
      }
    }
    return fragment;
  }
  activateDefaultAction(rowIndex) {
    const tr = this.grid.tbody?.querySelector(`tr.dg-data-row[data-row-index="${rowIndex}"]`);
    const action = tr?.querySelector("[data-dg-default-action]");
    if (action instanceof HTMLElement) {
      action.click();
    }
  }
  #createActionControl(action, row, href, menu) {
    const grid = this.grid;
    const render = action.render ?? grid.options.actionRenderer;
    const content = render ? render({ action, row, grid }) : null;
    let el;
    if (content instanceof Element && (content.tagName === "BUTTON" || content.tagName === "A")) {
      el = content;
    } else {
      const isLink = href !== null;
      el = document.createElement(isLink ? "a" : "button");
      if (!isLink) {
        el.type = "button";
      }
      if (content === null || content === undefined) {
        el.textContent = action.label ?? action.name;
      } else {
        applyContent(el, content);
        if (menu) {
          const label = document.createElement("span");
          label.className = "dg-action-label";
          label.textContent = action.label ?? action.name;
          el.append(label);
        } else if (content instanceof Node || typeof content === "object" && content.html !== undefined) {
          el.setAttribute("aria-label", action.label ?? action.name);
        }
      }
    }
    if (href !== null && !el.hasAttribute("href")) {
      el.href = href;
    }
    return el;
  }
  createActionElement(action, row, rowIndex, menu = false) {
    const grid = this.grid;
    const rowKey = grid.resolveRowKey(row, rowIndex);
    const ctx = { grid, action, rowKey };
    const resolvedHref = action.href ? typeof action.href === "function" ? action.href(row, ctx) : interpolate(action.href, row) : null;
    const href = normalizeActionHref(resolvedHref);
    const el = this.#createActionControl(action, row, href, menu);
    el.dataset.action = action.name;
    if (action.intent) {
      el.dataset.intent = action.intent;
      el.classList.add(`dg-intent-${action.intent}`);
    }
    styleControl(grid, el, "action", action.class);
    const isDisabled = typeof action.disabled === "function" ? action.disabled(row, ctx) : Boolean(action.disabled);
    if (isDisabled) {
      if (el.tagName === "BUTTON") {
        el.disabled = true;
      }
      el.setAttribute("aria-disabled", "true");
      el.classList.add("dg-disabled");
    }
    const message = resolveActionConfirmation(action.confirm, grid.labels.areYouSure, row, ctx);
    const dispatchAction = (ev) => {
      ev.stopPropagation();
      if (isDisabled) {
        ev.preventDefault();
        return;
      }
      if (message !== null && !window.confirm(message)) {
        ev.preventDefault();
        return;
      }
      const accepted = dispatch(grid, "action", {
        action,
        name: action.name,
        row,
        rowKey,
        rowIndex,
        trigger: el,
        originalEvent: ev
      }, { cancelable: true });
      if (!accepted) {
        ev.preventDefault();
      }
      const menu = this.menu;
      if (menu?.contains(el)) {
        menu.hidePopover?.();
        if (el.tagName === "BUTTON" || !accepted) {
          this.activeInvoker?.focus?.();
        }
      }
    };
    el.addEventListener("click", dispatchAction);
    return el;
  }
}
var row_actions_default = RowActions;

// src/plugins/editable-column.js
class EditableColumn extends base_plugin_default {
  #mounted = new WeakSet;
  afterRender(context) {
    if (context !== "body") {
      return;
    }
    const grid = this.grid;
    const columns = new Map;
    for (const column of grid.getColumns()) {
      columns.set(grid.getColumnId(column), column);
    }
    const cells = grid.querySelectorAll("tbody td.dg-editable-col");
    for (const td of cells) {
      if (this.#mounted.has(td)) {
        continue;
      }
      const rowIndex = Number.parseInt(td.dataset.rowIndex ?? "");
      const column = columns.get(td.getAttribute("data-column-id") ?? "");
      const item = grid.rows[rowIndex];
      if (!column || !item) {
        continue;
      }
      this.makeEditableInput(td, column, item, rowIndex);
      this.#mounted.add(td);
    }
  }
  makeEditableInput(td, column, item, i) {
    if (column.renderEditor) {
      this.#makeCustomEditor(td, column, item);
      return;
    }
    if (column.editableType === "select") {
      this.makeEditableSelect(td, column, item, i);
      return;
    }
    if (column.editableType === "checkbox") {
      this.makeEditableCheckbox(td, column, item, i);
      return;
    }
    const grid = this.grid;
    const field = column.field;
    if (!field) {
      return;
    }
    const gridId = grid.getAttribute("id") ?? "";
    const input = document.createElement("input");
    input.type = column.editableType || "text";
    if (input.type === "email") {
      input.inputMode = "email";
    }
    if (input.type === "decimal") {
      input.type = "text";
      input.inputMode = "decimal";
    }
    input.autocomplete = "off";
    input.spellcheck = false;
    input.classList.add("dg-editable");
    input.classList.add("dg-skin");
    input.name = `${gridId.replaceAll("-", "_")}[${i + 1}][${field}]`;
    input.setAttribute("aria-label", column.title ?? field);
    input.dataset.field = field;
    const { displayed, commit, reject, startEditing } = this.#cellLifecycle(td, input, column, item, () => input.value, (value) => {
      input.value = value;
    });
    input.value = displayed();
    input.addEventListener("click", (ev) => ev.stopPropagation());
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        if (this.grid.options.enterMovesDown) {
          if (commit() && !this.#focusNextEditable(td, column)) {
            input.blur();
          }
        } else {
          input.blur();
        }
      } else if (ev.key === "Escape") {
        reject();
        input.blur();
      }
    });
    input.addEventListener("focus", startEditing);
    input.addEventListener("blur", commit);
    td.replaceChildren(input);
  }
  makeEditableSelect(td, column, item, i) {
    const grid = this.grid;
    const field = column.field;
    if (!field) {
      return;
    }
    const gridId = grid.getAttribute("id") ?? "";
    const select = document.createElement("select");
    select.classList.add("dg-editable");
    select.classList.add("dg-skin");
    select.name = `${gridId.replaceAll("-", "_")}[${i + 1}][${field}]`;
    select.setAttribute("aria-label", column.title ?? field);
    select.dataset.field = field;
    const { displayed, commit, startEditing } = this.#cellLifecycle(td, select, column, item, () => select.value, (value) => {
      select.value = value;
    });
    for (const entry of column.editableOptions ?? []) {
      const value = typeof entry === "string" ? entry : entry.value;
      const label = typeof entry === "string" ? entry : entry.label ?? entry.value;
      addSelectOption(select, value, label);
    }
    const syncValue = () => {
      select.dataset.value = select.value;
    };
    select.value = displayed();
    syncValue();
    select.addEventListener("click", (ev) => ev.stopPropagation());
    select.addEventListener("focus", startEditing);
    select.addEventListener("change", () => {
      commit();
      syncValue();
    });
    select.addEventListener("blur", () => {
      commit();
      syncValue();
    });
    const wrap = document.createElement("span");
    wrap.className = "dg-select-field";
    wrap.appendChild(select);
    td.replaceChildren(wrap);
  }
  makeEditableCheckbox(td, column, item, i) {
    const grid = this.grid;
    const field = column.field;
    if (!field) {
      return;
    }
    const gridId = grid.getAttribute("id") ?? "";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.classList.add("dg-editable");
    styleControl(grid, input, "check");
    input.name = `${gridId.replaceAll("-", "_")}[${i + 1}][${field}]`;
    input.setAttribute("aria-label", column.title ?? field);
    input.dataset.field = field;
    const { displayed, commit, startEditing } = this.#cellLifecycle(td, input, column, item, () => String(input.checked), (value) => {
      input.checked = value === "true";
    });
    input.checked = displayed() === "true";
    input.addEventListener("click", (ev) => ev.stopPropagation());
    input.addEventListener("focus", startEditing);
    input.addEventListener("change", commit);
    input.addEventListener("blur", commit);
    td.replaceChildren(input);
  }
  #makeCustomEditor(td, column, item) {
    const grid = this.grid;
    if (!column.field) {
      return;
    }
    const endEditing = () => {
      td.removeAttribute("data-editing");
    };
    const commit = (value) => {
      const raw = typeof value === "boolean" ? value ? "true" : "false" : String(value ?? "");
      return this.#commitValue(td, column, item, raw, {
        reject: endEditing,
        endEditing
      });
    };
    const cancel = () => {
      endEditing();
    };
    const ctx = {
      value: this.#displayed(column, item),
      row: item,
      column,
      grid,
      commit,
      cancel
    };
    td.replaceChildren();
    const renderEditor = column.renderEditor;
    applyContent(td, renderEditor(ctx));
  }
  #cellLifecycle(td, control, column, item, getValue, setValue) {
    const displayed = () => this.#displayed(column, item);
    const startEditing = () => {
      td.dataset.editing = "";
      td.removeAttribute("data-invalid");
      td.removeAttribute("title");
      control.removeAttribute("aria-invalid");
    };
    const endEditing = () => {
      td.removeAttribute("data-editing");
    };
    const reject = (message = null) => {
      setValue(displayed());
      endEditing();
      if (message) {
        td.dataset.invalid = "";
        td.title = message;
        control.setAttribute("aria-invalid", "true");
      }
    };
    const commit = () => {
      return this.#commitValue(td, column, item, getValue(), { reject, endEditing });
    };
    return { displayed, commit, reject, startEditing, endEditing };
  }
  #displayed(column, item) {
    const value = item[column.field];
    return value === undefined || value === null ? "" : String(value);
  }
  #commitValue(td, column, item, rawValue, { reject, endEditing }) {
    const field = column.field;
    if (rawValue === this.#displayed(column, item)) {
      endEditing();
      return true;
    }
    const error = this.validate(column, rawValue, item);
    if (error) {
      reject(error);
      return false;
    }
    const prev = item[field];
    let value = rawValue;
    if (typeof prev === "boolean") {
      value = rawValue === "true";
    } else if (typeof prev === "number") {
      if (rawValue.trim() === "") {
        reject();
        return false;
      }
      const parsed = Number(rawValue);
      if (!Number.isFinite(parsed)) {
        reject();
        return false;
      }
      value = parsed;
    }
    item[field] = value;
    if (!dispatch(this.grid, "edit", { data: item, value, field, column }, { cancelable: true })) {
      item[field] = prev;
      reject();
      return false;
    }
    endEditing();
    return true;
  }
  #focusNextEditable(td, column) {
    const row = td.closest("tr.dg-data-row");
    let next = row ? row.nextElementSibling : null;
    while (next && !(next instanceof HTMLTableRowElement && next.classList.contains("dg-data-row"))) {
      next = next.nextElementSibling;
    }
    if (!next) {
      return false;
    }
    const id = this.grid.getColumnId(column);
    let cell = null;
    for (const candidate of next.cells) {
      if (candidate.dataset.columnId === id) {
        cell = candidate;
        break;
      }
    }
    if (!cell || cell.hasAttribute("hidden")) {
      return false;
    }
    const control = cell.querySelector(".dg-editable, input, select, textarea, button, [tabindex]:not([tabindex='-1'])");
    if (!control) {
      return false;
    }
    control.focus();
    return true;
  }
  validate(column, value, row) {
    const ctx = { row, column, grid: this.grid };
    const res = column.validate?.(value, ctx) ?? this.grid.options.validate?.(value, ctx);
    if (typeof res === "string") {
      return res;
    }
    return res === false ? "Invalid value" : null;
  }
}
var editable_column_default = EditableColumn;

// src/plugins/save-state.js
var STATE_EVENTS = ["bodyRendered", "columnVisibility", "columnResized", "columnReordered"];

class SaveState extends base_plugin_default {
  #onStateChanged;
  #warnedMissingId;
  #userWidthIds;
  constructor(grid) {
    super(grid);
    this.#onStateChanged = null;
    this.#warnedMissingId = false;
    this.#userWidthIds = new Set;
    this.log("Init");
  }
  connected() {
    this.log("connected");
    const grid = this.grid;
    if (!grid.options.saveState) {
      this.log("disabled");
      return;
    }
    if (!this.#canPersist()) {
      return;
    }
    this.log("enabled");
    const cachedState = this.#getState();
    if (cachedState) {
      this.log("restore state");
      if (Array.isArray(cachedState.columns)) {
        this.#restoreColumns(cachedState.columns);
      }
      if (cachedState.query) {
        grid.restoreQuery(cachedState.query);
      }
    }
    this.#listen();
  }
  #listen() {
    if (this.#onStateChanged) {
      return;
    }
    const grid = this.grid;
    this.#onStateChanged = (event) => this.#onGridEvent(event);
    for (const eventName of STATE_EVENTS) {
      grid.addEventListener(eventName, this.#onStateChanged);
    }
    this.#update();
  }
  #unlisten() {
    if (!this.#onStateChanged) {
      return;
    }
    for (const eventName of STATE_EVENTS) {
      this.grid.removeEventListener(eventName, this.#onStateChanged);
    }
    this.#onStateChanged = null;
  }
  saveStateChanged(enabled) {
    if (enabled && this.#canPersist()) {
      this.#listen();
    } else {
      this.#unlisten();
    }
  }
  disconnected() {
    this.#unlisten();
  }
  #onGridEvent(event) {
    if (event.type === "columnResized") {
      const detail = event.detail;
      if (typeof detail?.id === "string") {
        this.#userWidthIds.add(detail.id);
      }
    }
    this.#update();
  }
  #update() {
    const grid = this.grid;
    if (!grid.options.saveState || !hasStableId(grid) || !grid.classList.contains("dg-initialized")) {
      return;
    }
    this.#setState({
      query: grid.query,
      columns: grid.options.columns.map((column) => {
        const id = grid.getColumnId(column);
        const state = { id, hidden: Boolean(column.hidden) };
        if (this.#userWidthIds.has(id) && typeof column.width === "number") {
          state.width = column.width;
        }
        return state;
      })
    });
  }
  #restoreColumns(entries) {
    const grid = this.grid;
    const columns = grid.options.columns;
    const byId = new Map(columns.map((column) => [grid.getColumnId(column), column]));
    const byField = new Map(columns.map((column) => [column.field, column]));
    const known = [];
    const seen = new Set;
    for (const entry of entries) {
      if (!entry || typeof entry !== "object") {
        continue;
      }
      const target = entry.id != null ? byId.get(String(entry.id)) : byField.get(String(entry.field ?? ""));
      if (!target || seen.has(target)) {
        continue;
      }
      seen.add(target);
      known.push(target);
      if (Object.hasOwn(entry, "hidden")) {
        target.hidden = Boolean(entry.hidden);
      }
      if (typeof entry.width === "number" && Number.isFinite(entry.width)) {
        target.width = entry.width;
        this.#userWidthIds.add(grid.getColumnId(target));
      }
    }
    let next = 0;
    for (let i = 0;i < columns.length; i++) {
      if (seen.has(columns[i])) {
        columns[i] = known[next++];
      }
    }
  }
  log(...data) {
    this.grid.log("[Save-State] ", ...data);
  }
  #canPersist() {
    if (hasStableId(this.grid)) {
      return true;
    }
    if (!this.#warnedMissingId) {
      console.warn("saveState requires a stable id on <data-grid>; state persistence is disabled.");
      this.#warnedMissingId = true;
    }
    return false;
  }
  #getState() {
    let state;
    try {
      const raw = sessionStorage.getItem(`gridSaveState_${this.grid.id}`);
      if (raw) {
        state = JSON.parse(raw);
      }
    } catch {}
    return state;
  }
  #setState(state) {
    try {
      sessionStorage.setItem(`gridSaveState_${this.grid.id}`, JSON.stringify(state));
    } catch {}
  }
}
var save_state_default = SaveState;

// src/plugins/row-details.js
var DETAILS_CLASS = "dg-row-details";
var DIALOG_CLASS = "dg-details-dialog";
var DETAILS_PREFIX = "dg-details";
var DIALOG_CONTROL_CLASS = `${DETAILS_CLASS}-toggle-control-dialog`;

class RowDetails extends base_plugin_default {
  #dialog;
  #openKey;
  #openRow;
  constructor(grid) {
    super(grid);
    this.expanded = new Set;
    this.collapsed = new Set;
    this.#dialog = null;
    this.#openKey = null;
    this.#openRow = null;
  }
  connected() {
    this.grid.addEventListener("click", this);
  }
  disconnected() {
    this.grid.removeEventListener("click", this);
    this.#closeDialog(false);
  }
  hasDetails() {
    return typeof this.grid.options.rowDetails === "function" || this.#dialogMode();
  }
  onclick(event) {
    const target = event.target;
    if (!(target instanceof Element) || !this.grid.ownsControl(target)) {
      return;
    }
    if (target.closest(`.${DETAILS_PREFIX}-close`)) {
      event.stopPropagation();
      this.#closeDialog(true);
      return;
    }
    const button = target.closest(`.${DETAILS_CLASS}-toggle-control`);
    if (!button) {
      return;
    }
    event.stopPropagation();
    if (button.matches(":disabled")) {
      return;
    }
    const tr = button.closest("tr.dg-data-row");
    if (!tr) {
      return;
    }
    const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "", 10);
    const row = this.grid.rows[rowIndex];
    if (!Number.isInteger(rowIndex) || !row) {
      return;
    }
    const key = this.grid.resolveRowKey(row, rowIndex);
    this.toggle(key);
  }
  extendColumns(columns) {
    if (!this.hasDetails()) {
      return;
    }
    columns.unshift({
      id: "$details",
      virtual: true,
      position: "start",
      frozen: "start",
      width: 40,
      sortable: false,
      title: "",
      class: `dg-disclosure-cell ${DETAILS_CLASS}-toggle`,
      renderHeaderCell: (th) => th.classList.add("dg-not-resizable", "dg-not-sortable"),
      renderFilterCell: () => {},
      renderCell: (ctx) => this.createToggle(ctx)
    });
  }
  isExpanded(rowKey) {
    if (this.#dialogMode()) {
      return this.#openKey === String(rowKey);
    }
    return this.expanded.has(String(rowKey));
  }
  expand(rowKey) {
    if (this.#dialogMode()) {
      this.#openDialog(rowKey);
      return;
    }
    this.#change(rowKey, true);
  }
  collapse(rowKey) {
    if (this.#dialogMode()) {
      if (this.isExpanded(rowKey)) {
        this.#closeDialog(true);
      }
      return;
    }
    this.#change(rowKey, false);
  }
  toggle(rowKey) {
    if (this.#dialogMode()) {
      if (this.isExpanded(rowKey)) {
        this.collapse(rowKey);
      } else {
        this.expand(rowKey);
      }
      return;
    }
    this.#change(rowKey, !this.isExpanded(rowKey));
  }
  collapseAll() {
    if (this.#dialogMode()) {
      this.#closeDialog(true);
      return;
    }
    for (const key of this.expanded) {
      this.collapsed.add(key);
    }
    this.expanded.clear();
    this.grid.renderBody();
  }
  #change(rowKey, expanded) {
    const key = String(rowKey);
    const index = this.grid.rows.findIndex((row, rowIndex) => this.grid.resolveRowKey(row, rowIndex) === key);
    if (index < 0 || expanded && !this.#canShowDetails(this.grid.rows[index], key)) {
      return;
    }
    if (expanded) {
      this.expanded.add(key);
      this.collapsed.delete(key);
    } else {
      this.expanded.delete(key);
      this.collapsed.add(key);
    }
    const tr = this.grid.tbody?.querySelector(`tr.dg-data-row[data-row-index="${index}"]`);
    if (tr) {
      this.#setRowExpanded(tr, this.grid.rows[index], index, expanded, true);
    }
  }
  #detailId(rowIndex) {
    return `dg-row-detail-${this.grid.id}-${rowIndex}`;
  }
  #dialogMode() {
    return this.grid.options.detailsDisplay === "dialog";
  }
  #dialogId() {
    return `dg-details-dialog-${this.grid.id}`;
  }
  #canShowDetails(row, rowKey) {
    const available = this.grid.options.rowDetailsAvailable;
    return typeof available !== "function" || available({ row, rowKey, grid: this.grid });
  }
  createToggle({ row = {}, rowIndex = 0 }) {
    const key = this.grid.resolveRowKey(row, rowIndex);
    const expanded = this.isExpanded(key);
    const button = createDisclosureButton(`${DETAILS_CLASS}-toggle-control`);
    this.#syncToggle(button, row, rowIndex, expanded);
    return button;
  }
  #syncToggle(button, row, rowIndex, expanded) {
    button.disabled = !this.#canShowDetails(row, this.grid.resolveRowKey(row, rowIndex));
    expanded = expanded && !button.disabled;
    if (this.#dialogMode()) {
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-controls", this.#dialogId());
      button.removeAttribute("aria-expanded");
      button.classList.add(DIALOG_CONTROL_CLASS);
      button.setAttribute("aria-label", this.grid.formatLabel(this.grid.labels.showDetails, {
        row: this.grid.getRowLabel(row, rowIndex)
      }));
      button.classList.remove(`${DETAILS_CLASS}-toggle-control-open`);
      return;
    }
    button.removeAttribute("aria-haspopup");
    button.classList.remove(DIALOG_CONTROL_CLASS);
    button.setAttribute("aria-controls", this.#detailId(rowIndex));
    button.setAttribute("aria-expanded", String(expanded));
    button.setAttribute("aria-label", this.grid.formatLabel(expanded ? this.grid.labels.hideDetails : this.grid.labels.showDetails, {
      row: this.grid.getRowLabel(row, rowIndex)
    }));
    button.classList.toggle(`${DETAILS_CLASS}-toggle-control-open`, expanded);
  }
  #setRowExpanded(tr, row, rowIndex, expanded, emit) {
    const key = this.grid.resolveRowKey(row, rowIndex);
    const button = tr.querySelector(`.${DETAILS_CLASS}-toggle-control`);
    if (button) {
      this.#syncToggle(button, row, rowIndex, expanded);
    }
    const responsive = this.grid.getPlugin("ResponsiveGrid");
    if (typeof responsive?.followDisclosure === "function") {
      responsive.followDisclosure(tr, expanded);
    }
    const id = this.#detailId(rowIndex);
    const current = [...this.grid.tbody?.children ?? []].find((row) => row.id === id);
    if (!expanded) {
      current?.remove();
    } else if (!current) {
      const renderer = this.grid.options.rowDetails;
      if (typeof renderer !== "function") {
        return;
      }
      const { row: detailRow, cell: td } = createSpanningRow(this.grid, {
        id,
        className: `${DETAILS_CLASS}-row`
      });
      applyContent(td, renderer({ row, rowKey: key, grid: this.grid }));
      const responsiveRow = tr.nextElementSibling?.classList.contains("dg-responsive-child-row") ? tr.nextElementSibling : null;
      const anchor = responsiveRow || tr;
      anchor.parentNode?.insertBefore(detailRow, anchor.nextSibling);
    }
    if (emit) {
      dispatch(this.grid, "rowDetailsToggle", { row, rowKey: key, expanded });
    }
  }
  afterRender(context) {
    if (context !== "body" || this.#dialogMode() || typeof this.grid.options.rowDetails !== "function") {
      return;
    }
    for (const tr of this.grid.querySelectorAll("tbody > tr.dg-data-row")) {
      const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "0", 10) || 0;
      const row = this.grid.rows[rowIndex];
      if (!row) {
        continue;
      }
      const key = this.grid.resolveRowKey(row, rowIndex);
      if (!this.#canShowDetails(row, key)) {
        this.expanded.delete(key);
        continue;
      }
      if (this.grid.options.rowDetailsStartOpen && !this.collapsed.has(key)) {
        this.expanded.add(key);
      }
      if (this.expanded.has(key)) {
        this.#setRowExpanded(tr, row, rowIndex, true, false);
      }
    }
  }
  updateLabels() {
    const close = this.#dialog?.querySelector(`.${DETAILS_PREFIX}-close`);
    if (close) {
      close.setAttribute("aria-label", this.grid.labels.closeDialog);
    }
    for (const tr of this.grid.querySelectorAll("tbody > tr.dg-data-row")) {
      const rowIndex = Number.parseInt(tr.dataset.rowIndex ?? "0", 10) || 0;
      const row = this.grid.rows[rowIndex];
      const button = tr.querySelector(`.${DETAILS_CLASS}-toggle-control`);
      if (row && button) {
        this.#syncToggle(button, row, rowIndex, this.isExpanded(this.grid.resolveRowKey(row, rowIndex)));
      }
    }
  }
  #ensureDialog() {
    if (this.#dialog && this.grid.contains(this.#dialog)) {
      return this.#dialog;
    }
    const dialog = document.createElement("dialog");
    dialog.className = DIALOG_CLASS;
    dialog.id = this.#dialogId();
    const titleId = `${dialog.id}-title`;
    const close = document.createElement("button");
    close.type = "button";
    close.className = `${DETAILS_PREFIX}-close`;
    close.setAttribute("aria-label", this.grid.labels.closeDialog);
    const panel = document.createElement("div");
    panel.className = `${DETAILS_PREFIX}-panel`;
    const header = document.createElement("header");
    header.className = `${DETAILS_PREFIX}-header`;
    const title = document.createElement("h2");
    title.className = `${DETAILS_PREFIX}-title`;
    title.id = titleId;
    header.append(title);
    const body = document.createElement("div");
    body.className = `${DETAILS_PREFIX}-body`;
    panel.append(header, body);
    dialog.append(close, panel);
    dialog.setAttribute("aria-labelledby", titleId);
    dialog.addEventListener("close", () => {
      if (dialog.open) {
        return;
      }
      const key = this.#openKey;
      const row = this.#openRow;
      this.#openKey = null;
      this.#openRow = null;
      this.#endSession(key, row, true);
    });
    this.grid.append(dialog);
    this.#dialog = dialog;
    return dialog;
  }
  #renderDialog(dialog, row, rowIndex) {
    const title = dialog.querySelector(`.${DETAILS_PREFIX}-title`);
    if (title) {
      title.textContent = this.grid.getRowLabel(row, rowIndex);
    }
    const body = dialog.querySelector(`.${DETAILS_PREFIX}-body`);
    if (!body) {
      return;
    }
    body.replaceChildren();
    const list = document.createElement("dl");
    list.className = `${DETAILS_PREFIX}-list`;
    for (const column of this.grid.getColumns()) {
      const field = column.field;
      if (!field || column.virtual || column.attr || column.hidden) {
        continue;
      }
      const dt = document.createElement("dt");
      dt.textContent = column.title || field;
      const dd = document.createElement("dd");
      const ctx = {
        grid: this.grid,
        column,
        row,
        rowIndex,
        value: row[field]
      };
      if (column.renderCell) {
        const content = column.renderCell(ctx);
        applyContent(dd, content instanceof Node && content.isConnected ? content.cloneNode(true) : content);
      } else {
        this.grid.renderDefaultCell(dd, ctx);
      }
      list.append(dt, dd);
    }
    if (list.childElementCount) {
      body.append(list);
    }
    const renderer = this.grid.options.rowDetails;
    if (typeof renderer === "function") {
      const app = document.createElement("div");
      app.className = `${DETAILS_PREFIX}-app`;
      const content = renderer({ row, rowKey: this.grid.resolveRowKey(row, rowIndex), grid: this.grid });
      applyContent(app, content instanceof Node && content.isConnected ? content.cloneNode(true) : content);
      if (app.hasChildNodes()) {
        body.append(app);
      }
    }
  }
  #openDialog(rowKey) {
    if (!this.grid.isConnected) {
      return;
    }
    const key = String(rowKey);
    if (this.#openKey === key && this.#dialog?.open) {
      return;
    }
    const index = this.grid.rows.findIndex((row, rowIndex) => this.grid.resolveRowKey(row, rowIndex) === key);
    if (index < 0 || !this.#canShowDetails(this.grid.rows[index], key)) {
      return;
    }
    const row = this.grid.rows[index];
    if (this.#openKey !== null) {
      this.#closeDialog(true);
    }
    const dialog = this.#ensureDialog();
    this.#renderDialog(dialog, row, index);
    if (!dialog.querySelector(`.${DETAILS_PREFIX}-body`)?.hasChildNodes()) {
      this.grid.log("row details dialog has no content to show");
      return;
    }
    this.#openKey = key;
    this.#openRow = row;
    dialog.showModal();
    dispatch(this.grid, "rowDetailsToggle", { row, rowKey: key, expanded: true });
  }
  #closeDialog(emit = true) {
    const key = this.#openKey;
    const row = this.#openRow;
    if (key === null) {
      return;
    }
    this.#openKey = null;
    this.#openRow = null;
    if (this.#dialog?.open) {
      this.#dialog.close();
    }
    this.#endSession(key, row, emit);
  }
  #endSession(key, row, emit) {
    if (key === null) {
      return;
    }
    if (emit && row) {
      dispatch(this.grid, "rowDetailsToggle", { row, rowKey: key, expanded: false });
    }
    this.#restoreFocus(key);
  }
  #restoreFocus(rowKey) {
    if (!this.grid.isConnected) {
      return;
    }
    const active = document.activeElement;
    const insideClosedDialog = this.#dialog?.contains(active) ?? false;
    const usable = active instanceof HTMLElement && active !== document.body && active.isConnected;
    if (usable && !insideClosedDialog) {
      return;
    }
    const index = this.grid.rows.findIndex((row, rowIndex) => this.grid.resolveRowKey(row, rowIndex) === rowKey);
    const toggle = index < 0 ? null : this.grid.tbody?.querySelector(`tr.dg-data-row[data-row-index="${index}"] .${DETAILS_CLASS}-toggle-control`);
    if (toggle instanceof HTMLButtonElement && !toggle.matches(":disabled")) {
      toggle.focus();
      return;
    }
    this.grid.scrollEl?.focus();
  }
}
var row_details_default = RowDetails;

// data-grid.js
data_grid_default.registerPlugins({
  ColumnResizer: column_resizer_default,
  ContextMenu: context_menu_default,
  DraggableHeaders: draggable_headers_default,
  SelectableRows: selectable_rows_default,
  BulkActions: bulk_actions_default,
  FixedHeight: fixed_height_default,
  AutosizeColumn: autosize_column_default,
  ResponsiveGrid: responsive_grid_default,
  RowActions: row_actions_default,
  EditableColumn: editable_column_default,
  SaveState: save_state_default,
  RowDetails: row_details_default
});
if (!customElements.get("data-grid")) {
  customElements.define("data-grid", data_grid_default);
}
var data_grid_default2 = data_grid_default;
export {
  ArrayDataSource,
  data_grid_default as DataGrid,
  FetchDataSource,
  data_grid_default2 as default
};
