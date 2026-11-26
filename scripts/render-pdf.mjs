import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const [packet, output] = process.argv.slice(2);
if (!packet || !output)
  throw Error("Provide a printable edition JSON file and an output PDF path.");
const { chromium } = createRequire(
  new URL("../../openldr_ce/e2e/package.json", import.meta.url),
)("@playwright/test");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage();
  await page.goto(
    pathToFileURL(
      fileURLToPath(
        new URL("../portable/dist/laboratory.html", import.meta.url),
      ),
    ).href,
  );
  await page.locator("#file").setInputFiles(resolve(packet));
  await page.locator("article .identifier").waitFor();
  await page.pdf({
    path: resolve(output),
    printBackground: true,
    preferCSSPageSize: true,
  });
} finally {
  await browser.close();
}
