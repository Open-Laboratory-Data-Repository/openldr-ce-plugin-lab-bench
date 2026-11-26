import { createServer } from "node:http";
import { readFileSync } from "node:fs";
const html = readFileSync(
  new URL("../portable/dist/laboratory.html", import.meta.url),
);
const host = process.env.LAB_FILES_HOST || "127.0.0.1",
  port = Number(process.env.LAB_FILES_PORT || 5184);
createServer((req, res) => {
  if (
    !["HEAD", "GET"].includes(req.method) ||
    !["/", "/laboratory.html"].includes(req.url)
  ) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "cache-control": "no-cache",
    ...(req.url === "/laboratory.html"
      ? { "content-disposition": 'attachment; filename="laboratory.html"' }
      : {}),
  });
  res.end(req.method === "GET" ? html : undefined);
}).listen(port, host, () =>
  console.log("Laboratory files available at http://" + host + ":" + port),
);
