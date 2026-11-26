import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const { chromium } = createRequire(
  new URL("../../openldr_ce/e2e/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const origin = new URL(process.env.STUDIO_URL || "http://localhost:5173")
  .origin;
const output = process.env.BENCH_SCREENSHOTS;
if (output) mkdirSync(output, { recursive: true });

// Run in the live iframe so borders, field widths and the host sidebar are all measured together.
function inspect(sheet) {
  const left = sheet.getBoundingClientRect().left + sheet.clientLeft;
  const right = left + sheet.clientWidth;
  const inset = parseFloat(getComputedStyle(sheet).paddingRight);
  const failures = [];
  if (sheet.scrollWidth > sheet.clientWidth + 1)
    failures.push("horizontal overflow");
  function edges(el) {
    const r = el.getBoundingClientRect();
    if (Math.abs(r.left - left) > 1 || Math.abs(r.right - right) > 1) {
      failures.push(
        el.className +
          " edge gaps " +
          [r.left - left, right - r.right].join(", "),
      );
    }
  }
  for (const list of sheet.querySelectorAll(".sheet-rows")) {
    if (!list.children.length) continue;
    edges(list);
    for (const child of list.children) edges(child);
    if (getComputedStyle(list.firstElementChild).borderTopWidth !== "1px")
      failures.push("missing first row border: " + list.className);
  }
  for (const empty of sheet.querySelectorAll(".register-empty")) {
    edges(empty);
    edges(empty.querySelector("svg"));
    if (getComputedStyle(empty).borderTopWidth !== "1px")
      failures.push("missing empty border");
  }
  for (const field of sheet.querySelectorAll(
    "input:not([type=hidden]), textarea, button[role=combobox]",
  )) {
    if (
      field.getAttribute("aria-label") === "Rows per page" ||
      field.closest(".settings-list") ||
      !field.getClientRects().length
    )
      continue;
    const bounds = field.getBoundingClientRect();
    const gap = right - inset - bounds.right;
    const grid = field.closest(".fields, .fieldrow");
    const expectedWidth = grid
      ? parseFloat(getComputedStyle(grid).gridTemplateColumns.split(" ").at(-1))
      : right - left - 2 * inset;
    if (Math.abs(expectedWidth - bounds.width) > 1)
      failures.push(
        field.id + " width " + bounds.width + "; column " + expectedWidth,
      );
    if (Math.abs(gap) > 1)
      failures.push(
        (field.id || field.outerHTML.slice(0, 80)) +
          " field ends " +
          gap +
          "px from value edge",
      );
  }
  return failures;
}
async function run(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme: "dark",
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(origin + "/studio/x/lab-bench");
    const frame = page.frameLocator('iframe[title="plugin-lab-bench"]');
    const sheet = frame.getByRole("dialog");
    const button = (root, name) =>
      root.getByRole("button", { name, exact: true });
    async function tab(name) {
      await frame.locator(".department-nav").waitFor();
      const desktop = frame.getByRole("tab", { name, exact: true });
      if (await desktop.isVisible()) await desktop.click();
      else {
        await frame
          .getByRole("combobox", { name: "Laboratory department" })
          .click();
        await frame.getByRole("option", { name, exact: true }).click();
      }
    }
    async function action(name, inside = false) {
      await button(
        inside ? sheet : frame,
        inside ? "Record actions" : "Laboratory actions",
      ).click();
      await frame.getByRole("menuitem", { name, exact: true }).click();
    }
    async function check(name, shot = false) {
      assert.deepEqual(await sheet.evaluate(inspect), [], width + "px " + name);
      if (shot && output)
        await page.screenshot({
          path: join(output, name + "-" + width + ".png"),
          animations: "disabled",
        });
      console.log(width + "px " + name + " passed");
    }
    async function close() {
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
    }
    for (const [desk, menu, ready] of [
      ["Patients", "Register patient", "#identifier"],
      ["Reception", "Receive walk-in", "#walk-label"],
      ["Orders", "Create order", "#accession"],
      ["Referrals", "Receive referral file", "#incoming"],
      ["Reception", "Settings", ".settings-list"],
      ["Quality", "Add quality program", "#program-kind"],
      ["Quality", "Enrol proficiency scheme", "#provider"],
      ["Reception", "User guide", ".guide ol"],
      ["Orders", "Find earlier test orders", ".linelist > button"],
      ["Reports", "Lab activity report", "#from"],
    ]) {
      await tab(desk);
      await action(menu);
      await sheet.locator(ready).first().waitFor();
      await check(menu);
      if (menu === "Create order") {
        const test = sheet.getByLabel("Tests", { exact: true });
        await test.click();
        await frame
          .getByRole("searchbox", { name: "Search Tests" })
          .fill("Live check urinalysis");
        await frame
          .getByRole("option", { name: "Live check urinalysis", exact: true })
          .click();
        const selected = sheet.getByRole("group", { name: "Selected tests" });
        await selected.waitFor();
        await check("selected-tests");
        await selected.getByRole("button").click();
        await selected.waitFor({ state: "hidden" });
        const facility = sheet.getByLabel("Facility", { exact: true });
        await facility.click();
        const search = frame.getByRole("searchbox", {
          name: "Search Facility",
        });
        await search.fill("Live Check Clinic");
        await frame.getByRole("option").first().waitFor();
        if (output)
          await page.screenshot({
            path: join(output, "facility-matches-" + width + ".png"),
          });
        await search.fill("unmatched-layout-check");
        await frame.getByText("No matches", { exact: true }).waitFor();
        await page.keyboard.press("Escape");
        await sheet.getByLabel("Patient", { exact: true }).click();
        const picker = frame.getByRole("dialog", { name: "Choose patient" });
        const query = picker.getByRole("searchbox");
        await picker.locator(".linelist button").first().waitFor();
        await button(picker, "Next page").click();
        await picker.getByText(/^11–20 of /).waitFor();
        await query.fill("unmatched-layout-check");
        await picker
          .getByText("No matching patient", { exact: true })
          .waitFor();
        await query.fill(
          process.env.BENCH_PATIENT_IDENTIFIER || "TEST-LAB-DEMO-27bc0687",
        );
        const match = picker.locator(".linelist button");
        await match.first().waitFor();
        if (output)
          await page.screenshot({
            path: join(output, "patient-picker-" + width + ".png"),
            animations: "disabled",
          });
        await match.first().click();
        await sheet
          .getByRole("button", { name: "Patient", exact: true })
          .waitFor();
        assert.ok(
          (
            await sheet.getByLabel("Patient", { exact: true }).innerText()
          ).includes("Training Example"),
        );
        await sheet.getByLabel("Patient", { exact: true }).click();
        await button(picker, "Record actions").click();
        await frame
          .getByRole("menuitem", { name: "Clear selection", exact: true })
          .click();
        assert.equal(
          await sheet.getByLabel("Patient", { exact: true }).innerText(),
          "Choose patient",
        );
        await check("patient-picker");
      }
      if (menu === "Lab activity report") {
        await action("Run report", true);
        await sheet.locator(".measurements").first().waitFor();
        await check("activity-report", true);
        await sheet.locator("#from").fill("2000-01-01");
        await sheet.locator("#to").fill("2000-01-01");
        await action("Run report", true);
        await sheet.getByText("No tests in this period.").waitFor();
        await check("activity-report-empty", true);
      }
      if (menu === "Find earlier test orders") {
        await sheet.getByLabel("Find accession").fill("unmatched-layout-check");
        await sheet.getByText("No matching tests.").waitFor();
        await check("archive-empty");
      }
      await close();
    }
    async function record(label) {
      await frame.getByRole("searchbox").fill(label);
      await button(frame, label).click();
    }
    await tab("Quality");
    for (const [name, state, slug] of [
      [process.env.BENCH_QC_EMPTY, ".register-empty", "quality-empty"],
      [process.env.BENCH_QC_HISTORY, ".history li", "quality-history"],
    ])
      if (name) {
        await record(name);
        await sheet.locator(state).first().waitFor();
        await check(slug, true);
        await close();
      }
    await frame.getByRole("combobox", { name: "Quality register" }).click();
    await frame.getByRole("option", { name: "Proficiency schemes" }).click();
    if (process.env.BENCH_SCHEME_EMPTY) {
      await record(process.env.BENCH_SCHEME_EMPTY);
      await sheet.getByText("No cycles registered.").waitFor();
      await check("scheme-empty", true);
      await action("Register cycle", true);
      await sheet.locator("#code").waitFor();
      await check("register-cycle");
      await close();
    }
    if (process.env.BENCH_SCHEME_HISTORY) {
      await record(process.env.BENCH_SCHEME_HISTORY);
      const cycle = sheet.locator(".linelist button").first();
      await cycle.waitFor();
      await check("scheme-cycles", true);
      await cycle.click({ position: { x: 3, y: 12 } });
      await sheet.locator(".history li").first().waitFor();
      await check("cycle-history", true);
      await close();
    }
    if (process.env.BENCH_RESULT_ACCESSION) {
      await tab("Result entry");
      await button(frame, "Filter").click();
      await frame
        .getByLabel("Order accession", { exact: true })
        .fill(process.env.BENCH_RESULT_ACCESSION);
      await button(frame, "Apply").click();
      await button(frame, process.env.BENCH_RESULT_ACCESSION).click();
      const coded = sheet.getByRole("combobox", {
        name: "Live check symptoms",
      });
      await coded.waitFor();
      await check("result-and-specimen-history");
      for (const name of ["Live check positive", "Live check symptoms"]) {
        const trigger = sheet.getByRole("combobox", { name });
        const rect = await trigger.boundingBox();
        await trigger.click();
        const menu = frame.getByRole("listbox");
        await menu.waitFor();
        assert.ok(
          Math.abs((await menu.boundingBox()).width - rect.width) < 1,
          name + " menu width",
        );
        if (name.endsWith("symptoms")) {
          if (output)
            await page.screenshot({
              path: join(output, "coded-answers-" + width + ".png"),
            });
          await frame
            .getByRole("option", { name: "Cough", exact: true })
            .click();
          await button(sheet, "Remove Cough").click();
        } else await page.keyboard.press("Escape");
      }
      await sheet.locator("#reason").click();
      await frame.getByRole("option", { name: /^OTHER ·/ }).click();
      await sheet.locator("#reason-detail").fill("Example explanation");
      await sheet.locator("#reason").click();
      if (output)
        await page.screenshot({
          path: join(output, "clear-reason-" + width + ".png"),
          animations: "disabled",
        });
      await frame
        .getByRole("option", { name: "Clear selection", exact: true })
        .click();
      assert.equal(await sheet.locator("#reason-detail").count(), 0);
      assert.equal(await sheet.locator("#reason").innerText(), "Select a code");
      await button(sheet, "Record actions").click();
      assert.equal(
        await frame
          .getByRole("menuitem", { name: "Place on hold", exact: true })
          .getAttribute("aria-disabled"),
        "true",
      );
      await page.keyboard.press("Escape");
      await sheet.locator("#reason").click();
      await frame.getByRole("option", { name: /^OTHER ·/ }).click();
      assert.equal(await sheet.locator("#reason-detail").inputValue(), "");
      const exported = page.waitForEvent("download");
      await action("Export offline worksheet", true);
      const worksheet = await exported;
      await action("Import worksheet or analyser file", true);
      await sheet.locator("#worksheet-file").waitFor();
      await sheet.locator("#worksheet-file").setInputFiles({
        name: worksheet.suggestedFilename(),
        mimeType: "application/json",
        buffer: await readFile(await worksheet.path()),
      });
      await sheet.locator(".measurements").waitFor();
      await check("worksheet-import", true);
      await close();
    }
    for (const [desk, ready] of [
      ["Reception", ".facts"],
      ["Patients", ".facts"],
      ["Orders", ".linelist button"],
      ["Review", ".history li"],
      ["Reports", ".resourceid"],
      ["Referrals", ".facts"],
      ["Test catalog", ".facts"],
    ]) {
      await tab(desk);
      if (desk === "Patients") {
        if (!process.env.BENCH_PATIENT_IDENTIFIER) continue;
        await frame
          .getByRole("searchbox")
          .fill(process.env.BENCH_PATIENT_IDENTIFIER);
      }
      await frame.locator("tbody tr .rowlink").first().click();
      await sheet.locator(ready).first().waitFor();
      await check(desk + " record");
      await close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
try {
  await Promise.all([run(1440, 900), run(375, 812)]);
} finally {
  await browser.close();
}
