import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(
  new URL("../../openldr_ce/e2e/package.json", import.meta.url),
)("@playwright/test");
const origin = new URL(process.env.STUDIO_URL || "http://127.0.0.1:5173")
  .origin;
const output = process.env.BENCH_SCREENSHOTS;
const identifier = process.env.BENCH_PATIENT_IDENTIFIER;
if (!identifier)
  throw Error(
    "Provide a synthetic BENCH_PATIENT_IDENTIFIER for the patient register.",
  );
if (output) mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/studio/x/lab-bench");
  const frame = page.frameLocator('iframe[title="plugin-lab-bench"]');
  const shot = async (name) => {
    if (output)
      await page.screenshot({
        path: join(output, name + ".png"),
        animations: "disabled",
      });
  };
  const pick = frame.getByRole("combobox", {
    name: "Laboratory department",
    exact: true,
  });
  const input = frame.getByRole("searchbox");
  async function visit(name) {
    const tab = frame.getByRole("tab", { name, exact: true });
    if (await tab.isVisible()) return tab.click();
    await pick.click();
    await frame.getByRole("option", { name, exact: true }).click();
  }
  await frame.getByRole("tab", { name: "Reception", exact: true }).waitFor();
  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  if (await collapse.isVisible()) {
    await collapse.click();
    await page.waitForFunction(
      () => document.querySelector("aside").getBoundingClientRect().width <= 56,
    );
  }
  const views = [
    ["Reception", "Patient identifier", "Accession"],
    ["Patients", "Search patient name or ID", "Match by"],
    ["Orders", "Search requisition number", "Priority"],
    ["Result entry", "Search specimen label", "Order accession"],
    ["Review", "Search review accession", "Last handled by"],
    ["Reports", "Search report accession", "Edition"],
    ["Quality", "Search program or lot", "Program type"],
    ["Referrals", "Search referral accession", "Sending facility"],
    ["Test catalog", "Search test name or code", "LOINC mapping"],
  ];
  const row = frame.locator("tbody tr").first();
  async function closeSheet() {
    const sheet = frame.getByRole("dialog");
    assert.equal(
      await sheet.getByRole("button", { name: "Close", exact: true }).count(),
      0,
    );
    const actions = sheet.getByRole("button", {
      name: "Record actions",
      exact: true,
    });
    await actions.click();
    await frame.getByRole("menuitem", { name: "Close", exact: true }).click();
    await sheet.waitFor({ state: "hidden" });
  }
  async function checkRow() {
    await row.waitFor();
    const record = row.locator(".rowlink");
    const label = await record.getAttribute("aria-label");
    // A regular data cell and its whitespace open exactly one sheet.
    await row
      .locator("td")
      .nth(1)
      .click({ position: { x: 3, y: 5 } });
    const sheet = frame.getByRole("dialog");
    await sheet.waitFor();
    assert.equal(await sheet.count(), 1);
    await closeSheet();
    assert.ok(await record.evaluate((el) => el === document.activeElement));
    await record.press("Enter");
    await sheet.waitFor();
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
    await row
      .getByRole("button", { name: "Actions for " + label, exact: true })
      .click();
    const item = frame.getByRole("menuitem", {
      name: "Open record",
      exact: true,
    });
    await item.waitFor();
    assert.equal(await sheet.count(), 0);
    await item.click();
    await sheet.waitFor();
    await closeSheet();
  }
  for (const [tab, search, field] of views) {
    await visit(tab);
    await frame.getByRole("searchbox", { name: search, exact: true }).waitFor();
    if (tab === "Patients") await input.fill(identifier);
    await row.waitFor();
    await frame.getByRole("button", { name: "Filter", exact: true }).click();
    await frame.getByLabel(field, { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await checkRow();
    await shot(tab.toLowerCase().replaceAll(" ", "-"));
    console.log(
      tab + ": search, filter, row click, keyboard and separate menu passed",
    );
  }
  await visit("Quality");
  await frame.getByRole("combobox", { name: "Quality register" }).click();
  await frame.getByRole("option", { name: "Proficiency schemes" }).click();
  await frame.getByRole("searchbox", { name: "Search scheme name" }).waitFor();
  await checkRow();
  await visit("Referrals");
  await frame
    .getByRole("searchbox", { name: "Search referral accession" })
    .fill("TRANSFER-");
  await row.waitFor();
  await page.getByRole("button", { name: "Expand sidebar" }).click();
  // Same browser session: a narrower content pane switches controls and preserves the active register.
  await page.setViewportSize({ width: 880, height: 850 });
  await pick.waitFor();
  assert.equal(await pick.innerText(), "Referrals");
  assert.equal(await input.inputValue(), "TRANSFER-");
  assert.equal(await frame.getByRole("tab").count(), 0);
  assert.equal(
    await frame.getByRole("button", { name: "More tabs" }).count(),
    0,
  );
  await pick.click();
  assert.equal(await frame.getByRole("option").count(), views.length);
  await shot("resized-selector");
  await frame
    .getByRole("option", { name: "Result entry", exact: true })
    .click();
  await frame
    .getByRole("searchbox", { name: "Search specimen label" })
    .waitFor();
  await shot("resized-result-entry");
  await page.setViewportSize({ width: 1440, height: 900 });
  await frame
    .getByRole("tab", { name: "Result entry", selected: true })
    .waitFor();
  assert.equal(await pick.count(), 0);
  // Same outer width, different sidebar widths must also trigger remeasurement.
  await page.setViewportSize({ width: 860, height: 850 });
  await pick.waitFor();
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await frame
    .getByRole("tab", { name: "Result entry", selected: true })
    .waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await pick.waitFor();
  await visit("Test catalog");
  await row.waitFor();
  await row.locator(".rowlink").click();
  await frame.getByRole("dialog").waitFor();
  await closeSheet();
  assert.ok(
    await frame.locator("body").evaluate((el) => el.scrollWidth <= innerWidth),
  );
  await shot("mobile-catalog");
  await visit("Reception");
  await frame.getByRole("button", { name: "Queues", exact: true }).waitFor();
  for (const width of [800, 768, 730, 375, 320]) {
    await page.setViewportSize({ width, height: 812 });
    const { buttons, search, pane } = await frame
      .locator(".register-tools")
      .evaluate((el) => {
        const bounds = (node) => node.getBoundingClientRect().toJSON();
        return {
          buttons: [...el.querySelectorAll(".register-buttons > button")].map(
            bounds,
          ),
          search: bounds(el.querySelector("input")),
          pane: el.closest(".ledger").clientWidth,
        };
      });
    assert.equal(buttons.length, 4);
    if (pane > 736) {
      assert.ok(buttons.every((b) => Math.abs(b.top - search.top) < 1));
    } else {
      assert.ok(
        buttons.every(
          (b) =>
            b.top >= search.bottom && Math.abs(b.width - buttons[0].width) < 1,
        ),
      );
      if (pane > 336) assert.ok(buttons.every((b) => b.top === buttons[0].top));
    }
  }
  const resultAccession = process.env.BENCH_RESULT_ACCESSION;
  if (resultAccession) {
    await visit("Result entry");
    await frame.getByRole("button", { name: "Filter", exact: true }).click();
    await frame
      .getByLabel("Order accession", { exact: true })
      .fill(resultAccession);
    await frame.getByRole("button", { name: "Apply", exact: true }).click();
    await frame
      .getByRole("button", { name: resultAccession, exact: true })
      .click();
    const fields = frame.locator(".resultfields");
    await fields.getByRole("combobox").first().waitFor();
    for (const [width, height] of [
      [1440, 900],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height });
      const edges = await fields
        .locator("input,button[role=combobox],.codebtn")
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getBoundingClientRect().toJSON()),
        );
      assert.ok(edges.length > 1);
      assert.ok(
        edges.every(
          (edge) =>
            Math.abs(edge.left - edges[0].left) < 1 &&
            Math.abs(edge.right - edges[0].right) < 1,
        ),
      );
      console.log(
        width +
          "px result sheet: " +
          edges.length +
          " fields align at both edges.",
      );
    }
    await closeSheet();
  }
  const emptyPatient = process.env.BENCH_EMPTY_PATIENT;
  if (emptyPatient) {
    await visit("Patients");
    await frame
      .getByRole("searchbox", { name: "Search patient name or ID" })
      .fill(emptyPatient);
    await row.locator(".rowlink").click();
    const sheet = frame.getByRole("dialog");
    const empty = sheet.getByText("No orders for this patient.", {
      exact: true,
    });
    await empty.waitFor();
    for (const [width, height] of [
      [1440, 900],
      [375, 812],
    ]) {
      await page.setViewportSize({ width, height });
      const geometry = await sheet.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        const empty = el.querySelector(".register-empty");
        const stripes = empty.querySelector("svg").getBoundingClientRect();
        const rect = empty.getBoundingClientRect();
        const left = bounds.left + el.clientLeft;
        const right = left + el.clientWidth;
        return {
          left: rect.left - left,
          right: right - rect.right,
          stripesLeft: stripes.left - left,
          stripesRight: right - stripes.right,
          bottom: bounds.bottom - rect.bottom,
          border: getComputedStyle(empty).borderTopWidth,
          headingInset:
            el.querySelector(".panelhead").getBoundingClientRect().left - left,
          overflow: el.scrollWidth - el.clientWidth,
        };
      });
      for (const key of [
        "left",
        "right",
        "stripesLeft",
        "stripesRight",
        "bottom",
        "overflow",
      ]) {
        assert.ok(
          Math.abs(geometry[key]) <= 1,
          key + " " + JSON.stringify(geometry),
        );
      }
      assert.equal(geometry.border, "1px");
      assert.ok(geometry.headingInset >= 16);
      await shot("empty-patient-orders-" + width);
      console.log(
        width +
          "px patient sheet: stripes reach both edges and bottom, one 1px top rule.",
      );
    }
    await closeSheet();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Desktop, sidebar resize and mobile navigation passed; selection preserved and all departments reachable.",
  );
} finally {
  await browser.close();
}
