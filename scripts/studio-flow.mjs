import { createRequire } from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
const require = createRequire(
  new URL("../../openldr_ce/e2e/package.json", import.meta.url),
);
const { chromium } = require("@playwright/test");
const base = new URL(process.env.STUDIO_URL || "http://127.0.0.1:5173").origin;
const {
  BENCH_REVIEWER_TOKEN: token,
  BENCH_FACILITY_LABEL: facility,
  BENCH_TEST_LABEL: test,
  BENCH_SECOND_LABEL: second,
  BENCH_SCREENSHOTS: out,
} = process.env;
if (![token, facility, test, second].every(Boolean))
  throw Error(
    "Set BENCH_REVIEWER_TOKEN, BENCH_FACILITY_LABEL, BENCH_TEST_LABEL and BENCH_SECOND_LABEL.",
  );
if (out) fs.mkdirSync(out, { recursive: true });
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const containsTest = new RegExp(escapeRegex(test)),
  containsSecond = new RegExp(escapeRegex(second));
async function visitTab(frame, name) {
  await frame.locator(".department-nav").waitFor();
  const tab = frame.getByRole("tab", { name, exact: true });
  if (await tab.isVisible()) return tab.click();
  await frame
    .getByRole("combobox", { name: "Laboratory department", exact: true })
    .click();
  await frame.getByRole("option", { name, exact: true }).click();
}
async function flow(mobile) {
  const accession = "LAB-DEMO-" + crypto.randomUUID().slice(0, 8),
    uid = "TEST-" + accession;
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--no-sandbox"],
  });
  try {
    const page = await b.newPage({
      viewport: mobile
        ? { width: 375, height: 812 }
        : { width: 1440, height: 900 },
      colorScheme: "dark",
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => console.error(e.message));
    if (process.env.BENCH_OPERATOR_TOKEN)
      await page.route(base + "/api/**", (request) =>
        request.continue({
          headers: {
            ...request.request().headers(),
            authorization: "Bearer " + process.env.BENCH_OPERATOR_TOKEN,
          },
        }),
      );
    await page.goto(base + "/studio/x/lab-bench");
    const f = page.frameLocator('iframe[title="plugin-lab-bench"]');
    const snap = (name) =>
      out &&
      page.screenshot({
        path: out + "/" + (mobile ? "mobile-" : "desktop-") + name + ".png",
      });
    const menu = async (label, item) => {
      await f.getByRole("button", { name: label, exact: true }).click();
      await f.getByRole("menuitem", { name: item, exact: true }).click();
    };
    const act = async (name) => menu("Record actions", name);
    const next = async (name, notice) => {
      await act(name);
      await f
        .getByRole("dialog")
        .getByRole("status")
        .filter({ hasText: notice })
        .waitFor();
    };
    await f.getByRole("searchbox", { name: "Patient identifier" }).waitFor();
    await menu("Laboratory actions", "Register patient");
    await f.getByLabel("Given name").fill("Training");
    await f.getByLabel("Family name").fill("Example");
    await f.getByLabel("Birth date").fill("2000-03-01");
    await f.getByRole("dialog").getByLabel("Patient identifier").fill(uid);
    const pick = async (id, q) => {
      await f.locator("#" + id).click();
      await f.locator(".option-menu input").fill(q);
      await f.getByRole("option", { name: q, exact: true }).click();
    };
    await pick("facility", facility);
    await act("Register patient");
    await f.getByText("Patient registered", { exact: true }).waitFor();
    console.log("registered");
    await act("Create order");
    await f.getByLabel("Accession", { exact: true }).fill(accession);
    await pick("facility", facility);
    await pick("test", test);
    await pick("test", second);
    await f.getByLabel("Requested by").fill("Training clinic");
    await f.getByLabel("Urgent", { exact: true }).click();
    await next("Create order", "Order created");
    await f.getByRole("button", { name: containsTest }).waitFor();
    console.log("case created", accession);
    const requested = f.getByRole("dialog").locator(".linelist > button");
    const fullRows = await requested.evaluateAll((buttons) => {
      const sheet = buttons[0].closest('[role="dialog"]');
      const left = sheet.getBoundingClientRect().left + sheet.clientLeft;
      const right = left + sheet.clientWidth;
      return buttons.every((button, index) => {
        const row = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        return (
          Math.abs(row.left - left) < 1 &&
          Math.abs(row.right - right) < 1 &&
          style.borderTopWidth === "1px" &&
          style.borderBottomWidth ===
            (index === buttons.length - 1 ? "1px" : "0px")
        );
      });
    });
    assert.ok(
      fullRows,
      "Requested tests must have full-width rows with one line at each boundary.",
    );
    await snap("order");
    await f
      .getByRole("button", { name: containsTest })
      .click({ position: { x: 2, y: 12 } });
    await next("Receive specimen", "Received");
    await next("Start work", "Claimed");
    await f.locator("#result").fill("Synthetic exercise result");
    await next("Save draft", "Draft saved");
    await f.locator("#result").waitFor();
    await snap("result-entry");
    await next("Submit result for review", "Submitted for review");
    await act("Close");
    await visitTab(f, "Orders");
    await f.getByRole("button", { name: accession, exact: true }).click();
    await f.getByRole("button", { name: containsSecond }).click();
    await f.locator("#reject-code").click();
    await f.getByRole("option").first().click();
    await next("Reject specimen", "Specimen rejected");
    await f.locator("#sample-label").fill(accession + "-R2");
    await next("Receive redraw", "Replacement received");
    await act("Close");
    await visitTab(f, "Reception");
    await f.getByRole("searchbox", { name: "Patient identifier" }).waitFor();
    await f.getByRole("table").waitFor();
    await f.getByRole("searchbox", { name: "Patient identifier" }).waitFor();
    await snap("reception");
    assert.equal(
      await f
        .locator("body")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
      true,
    );
    await f.locator("#lookup").fill(uid);
    await f.getByRole("button", { name: "Find patient", exact: true }).click();
    await f.getByRole("button", { name: /Training Example/ }).waitFor();
    console.log("reception linked patient match");
    const reviewer = await b.newPage({
      viewport: mobile
        ? { width: 375, height: 812 }
        : { width: 1440, height: 900 },
      colorScheme: "dark",
    });
    reviewer.setDefaultTimeout(14000);
    await reviewer.route(base + "/api/**", (r) =>
      r.continue({
        headers: { ...r.request().headers(), authorization: "Bearer " + token },
      }),
    );
    await reviewer.goto(base + "/studio/x/lab-bench");
    const rf = reviewer.frameLocator('iframe[title="plugin-lab-bench"]');
    await visitTab(rf, "Review");
    await rf
      .getByRole("searchbox", { name: "Search review accession" })
      .fill(accession);
    await rf.getByRole("button", { name: accession, exact: true }).click();
    async function approve(item, notice) {
      await rf.getByRole("button", { name: "Record actions" }).click();
      await rf.getByRole("menuitem", { name: item, exact: true }).click();
      await rf
        .getByRole("dialog")
        .getByRole("status")
        .filter({ hasText: notice })
        .waitFor();
    }
    await approve("Accept result", "Reviewed");
    await approve("Issue report to CE", "Report issued");
    console.log("released");
    await rf.getByRole("button", { name: "Record actions" }).click();
    await rf.getByRole("menuitem", { name: "Close", exact: true }).click();
    await visitTab(rf, "Reports");
    await rf.getByRole("button", { name: accession, exact: true }).click();
    await rf.getByText("CE DiagnosticReport", { exact: true }).waitFor();
    if (out)
      await reviewer.screenshot({
        path: out + "/" + (mobile ? "mobile" : "desktop") + "-report.png",
      });
    await rf.getByRole("button", { name: "Record actions" }).click();
    const download = reviewer.waitForEvent("download");
    await rf.getByRole("menuitem", { name: "Download report" }).click();
    const file = await download;
    assert.match(
      fs.readFileSync(await file.path(), "utf8"),
      /Synthetic exercise result/,
    );
    console.log(
      "Download and " +
        (mobile ? "375x812" : "1440x900") +
        " patient-to-report Studio flow passed: " +
        accession,
    );
  } finally {
    await b.close();
  }
}
await flow(false);
await flow(true);
