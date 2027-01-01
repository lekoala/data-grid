import { expect, test } from "bun:test";
import DataGrid from "../data-grid.js";
import { ArrayDataSource } from "../src/data-source.js";
import { change } from "./helpers.js";

const rows = Array.from({ length: 30 }, (_, i) => ({ id: i + 1, name: `row${i}` }));

async function makeReadyGrid(opts = {}, data = rows) {
    const options = { ...opts };
    if (data !== null) {
        options.dataSource = new ArrayDataSource(data);
    }
    const inst = new DataGrid(options);
    document.body.appendChild(inst);
    await new Promise((resolve) => {
        inst.addEventListener("connected", resolve, { once: true });
        setTimeout(resolve, 2000);
    });
    return inst;
}

function removeGrid(inst) {
    document.body.removeChild(inst);
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20));

test("the footer is grid chrome outside the table scroller", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });
    const footer = inst.footerEl;
    expect(footer).toBeTruthy();
    // No tfoot: the footer never scrolls horizontally with the table.
    expect(inst.querySelector("tfoot")).toBeNull();
    expect(footer.closest(".dg-frame")).toBe(inst.querySelector(":scope > .dg-frame"));
    expect(footer.parentElement).toBe(inst.querySelector(":scope > .dg-frame"));
    expect(footer.previousElementSibling).toBe(inst.scrollEl);
    expect(inst.table.contains(footer)).toBe(false);
    removeGrid(inst);
});

test("the page-size select and its caret wrapper toggle together", async () => {
    const inst = await makeReadyGrid({ showPageSize: false });
    const select = inst.querySelector(".dg-select-per-page");
    const field = select.closest(".dg-select-field");
    expect(select.hidden).toBe(true);
    expect(field.hidden).toBe(true);
    expect(field.closest(".dg-page-nav").hidden).toBe(true);
    expect(inst.querySelector(".dg-meta").textContent).toBe("1–10 of 30");

    inst.setAttribute("show-page-size", "");
    expect(select.hidden).toBe(false);
    expect(field.hidden).toBe(false);
    expect(field.closest(".dg-page-nav").hidden).toBe(false);
    expect(inst.querySelector(".dg-meta").textContent).toBe("");
    removeGrid(inst);
});

test("showPageInput omits the jump field without removing page navigation", async () => {
    const inst = await makeReadyGrid({ showPageInput: false });
    expect(inst.inputPage.hidden).toBe(true);
    expect(inst.btnPrev.hidden).toBe(false);
    expect(inst.btnNext.hidden).toBe(false);

    inst.setAttribute("show-page-input", "true");
    expect(inst.inputPage.hidden).toBe(false);
    inst.setAttribute("show-page-input", "false");
    expect(inst.inputPage.hidden).toBe(true);
    removeGrid(inst);
});

test("the page-size select represents an unlisted current size", async () => {
    const inst = await makeReadyGrid({ initialQuery: { pageSize: 15 } });
    expect(inst.selectPerPage.value).toBe("15");
    expect([...inst.selectPerPage.options].map((option) => Number(option.value))).toContain(15);

    await inst.setQuery({ pageSize: 10 });
    expect(inst.selectPerPage.value).toBe("10");
    expect([...inst.selectPerPage.options].map((option) => Number(option.value))).not.toContain(15);
    removeGrid(inst);
});

test("the results window stays visible when page size is hidden and restored", async () => {
    const inst = await makeReadyGrid();
    const meta = inst.querySelector(".dg-meta");
    const field = inst.selectPerPage.closest(".dg-select-field");
    const range = field.querySelector(".dg-page-range");
    expect(field.hidden).toBe(false);
    expect(meta.textContent).toBe("");
    expect(range.textContent).toBe("1–10 of 30");

    inst.setAttribute("show-page-size", "false");
    expect(field.hidden).toBe(true);
    expect(meta.textContent).toBe("1–10 of 30");

    await inst.setQuery({ page: 2 });
    expect(meta.textContent).toBe("11–20 of 30");
    inst.setAttribute("show-page-size", "true");
    expect(field.hidden).toBe(false);
    expect(meta.textContent).toBe("");
    expect(range.textContent).toBe("11–20 of 30");
    removeGrid(inst);
});

test("page and page-size attributes seed only the initial query", async () => {
    const inst = new DataGrid({ dataSource: new ArrayDataSource(rows) });
    inst.setAttribute("page", "2");
    inst.setAttribute("page-size", "5");
    document.body.appendChild(inst);
    await new Promise((resolve) => {
        inst.addEventListener("connected", resolve, { once: true });
        setTimeout(resolve, 2000);
    });

    expect(inst.query.page).toBe(2);
    expect(inst.query.pageSize).toBe(5);
    expect(inst.rows[0].id).toBe(6);

    inst.setAttribute("page", "3");
    inst.setAttribute("page-size", "10");
    expect(inst.query.page).toBe(2);
    expect(inst.query.pageSize).toBe(5);
    removeGrid(inst);
});

test("page-sizes repopulates the existing select at runtime", async () => {
    const inst = await makeReadyGrid();

    inst.setAttribute("page-sizes", "5,20,40");

    expect([...inst.selectPerPage.options].map((option) => Number(option.value))).toEqual([5, 10, 20, 40]);
    expect(inst.selectPerPage.value).toBe("10");
    removeGrid(inst);
});

test("the page input only navigates on change and clamps out-of-range values", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });

    const input = inst.querySelector(".dg-input-page");
    expect(input.max).toBe("3");
    expect(inst.querySelector(".dg-pagination").getAttribute("aria-label")).toBe("Page 1 of 3");

    // Typing alone must not trigger a request
    input.value = "12";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    expect(inst.query.page).toBe(1);

    // Change clamps to the last valid page
    input.value = "12";
    change(input);
    await flush();
    expect(inst.query.page).toBe(3);
    expect(inst.rows[0].id).toBe(21);
    expect(inst.querySelector(".dg-pagination").getAttribute("aria-label")).toBe("Page 3 of 3");

    // Change back to page 1
    input.value = "1";
    change(input);
    await flush();
    expect(inst.query.page).toBe(1);
    expect(inst.rows[0].id).toBe(1);
    removeGrid(inst);
});

test("an invalid page value is discarded without navigating", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });
    const input = inst.querySelector(".dg-input-page");

    input.value = "abc";
    change(input);
    expect(inst.query.page).toBe(1);
    expect(input.value).toBe("1");
    removeGrid(inst);
});

test("zero results report a logical page 1/1", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 }, []);
    expect(inst.totalPages()).toBe(1);
    const input = inst.querySelector(".dg-input-page");
    expect(input.value).toBe("1");
    expect(input.disabled).toBe(true);
    removeGrid(inst);
});

test("autohide-pager hides the footer only when there is one logical page", async () => {
    for (const [count, hidden] of [
        [9, true],
        [10, true],
        [11, false],
    ]) {
        const data = Array.from({ length: count }, (_, i) => ({ id: i }));
        const inst = await makeReadyGrid({ autohidePager: true, pageSize: 10 }, data);
        expect(inst.totalPages()).toBe(hidden ? 1 : 2);
        expect(inst.footerEl.hidden).toBe(hidden);
        removeGrid(inst);
    }
});

test("a requested page beyond the last page refetches on the last valid page", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });

    await inst.setQuery({ page: 5 });
    // ArrayDataSource returns total 30 => 3 pages; page 5 no longer exists
    expect(inst.query.page).toBe(3);
    expect(inst.rows[0].id).toBe(21);
    expect(inst.rows).toHaveLength(10);
    removeGrid(inst);
});

test("setQuery keeps the page for page-only changes", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });

    await inst.setQuery({ page: 2 });
    await inst.setQuery({ page: 2 });
    expect(inst.query.page).toBe(2);
    expect(inst.rows[0].id).toBe(11);
    removeGrid(inst);
});

test("a custom data source returning a numeric string total paginates normally", async () => {
    const inst = await makeReadyGrid({ pageSize: 10 });
    const pageRows = Array.from({ length: 10 }, (_, i) => ({ id: i + 1 }));
    inst.applyResult({ rows: pageRows, total: "142" });
    expect(inst.total).toBe(142);
    expect(inst.totalPages()).toBe(15);
    const next = inst.querySelector(".dg-btn-next");
    expect(next.disabled).toBe(false);
    removeGrid(inst);
});

test("the footer shows the results window on the page size control and a plain page input", async () => {
    const inst = await makeReadyGrid();
    const meta = inst.querySelector(".dg-meta");
    const range = inst.querySelector(".dg-page-nav .dg-page-range");
    const pagination = inst.querySelector(".dg-pagination");
    // The range is the face of the page size select; the meta line stays empty.
    expect(range.textContent).toBe("1–10 of 30");
    expect(range.nextElementSibling).toBe(inst.selectPerPage);
    expect(meta.textContent).toBe("");
    // The page input sits between previous and next.
    expect(inst.inputPage.parentElement).toBe(pagination);
    expect(inst.inputPage.previousElementSibling.matches(".dg-btn-prev")).toBe(true);
    expect(inst.inputPage.nextElementSibling.matches(".dg-btn-next")).toBe(true);
    expect(pagination.getAttribute("aria-label")).toBe("Page 1 of 3");

    await inst.setQuery({ page: 2 });
    expect(pagination.getAttribute("aria-label")).toBe("Page 2 of 3");
    expect(range.textContent).toBe("11–20 of 30");

    await inst.setQuery({ search: "row1" });
    // row1, row10..row19
    expect(range.textContent).toBe("1–10 of 11");
    expect(pagination.getAttribute("aria-label")).toBe("Page 1 of 2");
    removeGrid(inst);
});

test("the page input is sized to the digits of the last page and follows the page count", async () => {
    const inst = await makeReadyGrid();
    const digits = () => inst.inputPage.style.getPropertyValue("--dg-page-digits");
    // 30 rows, 10 per page: 3 pages.
    expect(digits()).toBe("1");

    await inst.setQuery({ pageSize: 2 });
    // 15 pages.
    expect(digits()).toBe("2");

    await inst.setQuery({ search: "row1" });
    // row1, row10..row19: 11 rows, 6 pages.
    expect(inst.pages).toBe(6);
    expect(digits()).toBe("1");
    removeGrid(inst);
});

test("a page requested during the initial load survives its superseded response", async () => {
    const pending = [];
    const inst = new DataGrid({
        columns: [{ field: "name" }],
        dataSource: {
            load: ({ page }) =>
                new Promise((resolve) => pending.push(() => resolve({ rows: [{ name: `page ${page}` }], total: 50 }))),
        },
    });
    const changes = [];
    inst.addEventListener("querychange", (event) => changes.push(event.detail.query.page));
    document.body.appendChild(inst);
    await flush();
    expect(pending.length).toBe(1);

    inst.setQuery({ page: 2 });
    await flush();
    pending.shift()();
    await flush();
    // The initial load is over, page 2 is still in flight.
    expect(inst.loading).toBe(true);
    expect(inst.query.page).toBe(2);

    pending.shift()();
    await flush();
    expect(inst.rows).toEqual([{ name: "page 2" }]);
    expect(inst.query.page).toBe(2);
    expect(inst.inputPage.value).toBe("2");
    expect(changes).toEqual([2]);
    removeGrid(inst);
});

test("a failed first load keeps the requested page for the retry", async () => {
    const pages = [];
    const inst = await makeReadyGrid(
        {
            columns: [{ field: "name" }],
            initialQuery: { page: 3 },
            dataSource: {
                async load({ page }) {
                    pages.push(page);
                    if (pages.length === 1) {
                        throw new Error("Unavailable");
                    }
                    return { rows: [{ name: `page ${page}` }], total: 50 };
                },
            },
        },
        null,
    );
    await flush();
    expect(inst.query.page).toBe(3);
    expect(inst.querySelector(".dg-pagination").getAttribute("aria-label")).toBe("Page 3 of 3");

    await inst.refresh();
    expect(pages).toEqual([3, 3]);
    expect(inst.querySelector(".dg-pagination").getAttribute("aria-label")).toBe("Page 3 of 5");
    removeGrid(inst);
});

test("a page past the end never shows an inverted range while it loads or after it fails", async () => {
    let fail;
    const inst = await makeReadyGrid(
        {
            columns: [{ field: "name" }],
            dataSource: {
                load: ({ page }) =>
                    page === 7
                        ? new Promise((_, reject) => {
                              fail = () => reject(new Error("Unavailable"));
                          })
                        : Promise.resolve({ rows: [{ name: "row" }], total: 50 }),
            },
        },
        null,
    );
    const range = inst.querySelector(".dg-page-range");
    expect(range.textContent).toBe("1–10 of 50");

    const loading = inst.setQuery({ page: 7 });
    inst.updateLabels();
    expect(range.textContent).toBe("41–50 of 50");

    fail();
    await loading;
    expect(range.textContent).toBe("41–50 of 50");
    // No response confirmed the correction: a retry still asks for page 7.
    expect(inst.query.page).toBe(7);
    removeGrid(inst);
});
