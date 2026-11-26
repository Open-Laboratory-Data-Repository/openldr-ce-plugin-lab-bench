import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve, join } from "node:path";
const root = dirname(dirname(fileURLToPath(import.meta.url))),
  studio = resolve(root, "../openldr_ce/apps/studio"),
  require = createRequire(join(studio, "package.json"));
const { build } = createRequire(require.resolve("vite"))("esbuild");
const out = await build({
  entryPoints: [join(root, "portable/app.jsx")],
  bundle: true,
  minify: true,
  write: false,
  jsx: "automatic",
  alias: { "@": join(studio, "src") },
  nodePaths: [join(studio, "node_modules")],
  define: { "process.env.NODE_ENV": '"production"' },
});
const css =
  readFileSync(join(root, "dist/ui.html"), "utf8")
    .split("</style>")[0]
    .slice("<style>".length) +
  readFileSync(join(root, "portable/style.css"), "utf8");
const html =
  "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'\"><title>Laboratory files</title><style>" +
  css +
  '</style><div id="app"></div><script>' +
  out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script") +
  "</script></html>";
mkdirSync(join(root, "portable/dist"), { recursive: true });
writeFileSync(join(root, "portable/dist/laboratory.html"), html);
