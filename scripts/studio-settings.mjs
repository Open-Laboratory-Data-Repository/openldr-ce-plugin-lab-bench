import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const { chromium } = createRequire(
  new URL("../../openldr_ce/e2e/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const origin = new URL(process.env.STUDIO_URL || "http://localhost:5173")
  .origin;
const out = process.env.BENCH_SCREENSHOTS;
if (out) await mkdir(out, { recursive: true });
const actions = {
  Reception: ["Register patient", "Create order", "Receive walk-in"],
  Patients: ["Register patient"],
  Orders: ["Create order", "Find earlier test orders"],
  "Result entry": [],
  Review: [],
  Reports: ["Lab activity report"],
  Quality: ["Add quality program", "Enrol proficiency scheme"],
  Referrals: ["Receive referral file"],
  "Test catalog": [],
};
async function run(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme: "dark",
  });
  page.setDefaultTimeout(10000);
  try {
    const f = page.frameLocator('iframe[title="plugin-lab-bench"]');
    const btn = (root, name) => root.getByRole("button", { name, exact: true });
    const dialog = f.getByRole("dialog").last();
    const snap = (name) =>
      out &&
      page.screenshot({
        path: join(out, name + "-" + width + ".png"),
        animations: "disabled",
      });
    await page.goto(origin + "/studio/x/lab-bench");
    async function tab(name) {
      await f.locator(".department-nav").waitFor();
      const trigger = f.getByRole("tab", { name, exact: true });
      if (await trigger.isVisible()) await trigger.click();
      else {
        await f
          .getByRole("combobox", { name: "Laboratory department" })
          .click();
        await f.getByRole("option", { name, exact: true }).click();
      }
    }
    const menu = () => btn(f, "Laboratory actions").click();
    for (const [desk, items] of Object.entries(actions)) {
      await tab(desk);
      await menu();
      assert.deepEqual(
        await f.getByRole("menuitem").allTextContents(),
        [...items, "Refresh", "Settings", "User guide"],
        desk,
      );
      if (desk === "Quality") await snap("quality-menu");
      await page.keyboard.press("Escape");
    }
    console.log(width + "px all nine tab menus passed");
    await menu();
    await f.getByRole("menuitem", { name: "Settings", exact: true }).click();
    await dialog.locator(".settings-list table").first().waitFor();
    assert.equal(await dialog.getByRole("table").count(), 5);
    for (const el of await dialog.getByRole("switch").all()) {
      const gap = await el.evaluate(
        (e) =>
          e.closest("label").getBoundingClientRect().right -
          parseFloat(getComputedStyle(e.closest("label")).paddingRight) -
          e.getBoundingClientRect().right,
      );
      assert.ok(gap <= 1, "right-aligned switch: " + gap);
    }
    assert.ok(
      await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      "settings overflows",
    );
    await snap("settings");
    await btn(dialog, "Choose performing lab").click();
    const search = dialog.getByRole("searchbox", { name: "Search facilities" });
    await search.fill("Live Check Clinic");
    await dialog.getByRole("button", { name: /Live Check Clinic A/ }).waitFor();
    await snap("facility-picker");
    await dialog.getByRole("button", { name: /Live Check Clinic A/ }).click();
    await dialog.locator(".settings-list").first().waitFor();
    // Exercise a large directory without inserting fictitious facilities into CE.
    const endpoint = origin + "/api/plugins/lab-bench/broker";
    const calls = [];
    const facilities = Array.from({ length: 8000 }, (_, i) => ({
      id: "training-" + i,
      name: "Training facility " + String(i + 1).padStart(4, "0"),
      facilityCode: "T-" + (i + 1),
    }));
    await page.route(endpoint, (route) => {
      const { op } = route.request().postDataJSON();
      if (
        op.entrypoint !== "settings_directory" ||
        op.input.kind !== "facility"
      )
        return route.continue();
      const { q, offset, limit } = op.input;
      calls.push({ q, offset, limit });
      const matches = facilities.filter(
        (row) => row.name.includes(q) || row.facilityCode.includes(q),
      );
      return route.fulfill({
        json: {
          ok: true,
          data: {
            rows: matches.slice(offset, offset + limit),
            total: matches.length,
          },
        },
      });
    });
    await btn(dialog, "Choose performing lab").click();
    await dialog.getByText("1–10 of 8000").waitFor();
    assert.equal(await dialog.locator(".linelist > button").count(), 10);
    await btn(dialog, "Next page").click();
    await dialog.getByText("11–20 of 8000").waitFor();
    await dialog.getByRole("searchbox").fill("T-8000");
    await dialog
      .getByRole("button", { name: /Training facility 8000/ })
      .waitFor();
    assert.deepEqual(calls.at(-1), { q: "T-8000", offset: 0, limit: 10 });
    await page.keyboard.press("Escape");
    await page.unroute(endpoint);
    await dialog.locator(".settings-list").first().waitFor();
    console.log(
      width + "px simulated 8000 facilities: paged and found final code",
    );
    await btn(dialog, "Return reasons actions").click();
    await f.getByRole("menuitem", { name: "Add entry", exact: true }).click();
    await dialog.locator("#entry-code").fill("QA-DRAFT");
    await dialog.locator("#name-en").fill("Training draft");
    await btn(dialog, "Record actions").click();
    await f.getByRole("menuitem", { name: "Apply entry" }).click();
    await dialog.getByText("Unsaved changes").waitFor();
    await page.keyboard.press("Escape");
    await f.getByRole("dialog").waitFor({ state: "hidden" });
    await tab("Quality");
    await f.getByRole("searchbox").fill("Layout check empty control");
    await btn(f, "Layout check empty control").click();
    for (const id of ["measurement", "paired"]) {
      const field = dialog.locator("#" + id);
      await field.fill("-1.25");
      assert.deepEqual(
        await field.evaluate((el) => [
          el.valueAsNumber,
          el.validity.valid,
          el.inputMode,
          getComputedStyle(el).appearance,
        ]),
        [-1.25, true, "decimal", "textfield"],
      );
    }
    await dialog.locator("#measurement").focus();
    await snap("quality-inputs");
    await page.keyboard.press("Escape");
    await tab("Reports");
    await f.locator("tbody .rowlink").first().click();
    const narrative = dialog.locator(".reported-narrative > li");
    await narrative.waitFor();
    assert.equal(
      await narrative.evaluate((el) => getComputedStyle(el).listStyleType),
      "disc",
    );
    await dialog
      .getByText("Loading…", { exact: true })
      .waitFor({ state: "hidden" });
    await snap("report-bullet");
    console.log(
      width +
        "px settings, facility search, staged entry, decimal fields and report bullet passed",
    );
  } finally {
    await page.close();
  }
}
try {
  await Promise.all([run(1440, 900), run(375, 812)]);
} finally {
  await browser.close();
}
