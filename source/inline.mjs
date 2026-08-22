import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";

/**
 * Folds the built script into the HTML, leaving one file that depends on
 * nothing but drand. Prints its sha256 so the published reader can be
 * checked against the source in this repo.
 */

const dir = new URL("./dist/", import.meta.url);
const htmlPath = new URL("index.html", dir);
const jsPath = new URL("reader.js", dir);

const js = readFileSync(jsPath, "utf8");
let html = readFileSync(htmlPath, "utf8");

html = html.replace(
  /<script[^>]*src="[^"]*reader\.js"[^>]*><\/script>/,
  `<script type="module">\n${js}\n</script>`,
);
if (html.includes("reader.js")) {
  throw new Error("script tag not replaced — check the built HTML");
}

writeFileSync(htmlPath, html);
rmSync(jsPath);

const bytes = Buffer.from(html, "utf8");
console.log(`reader: dist/index.html — ${(bytes.length / 1024).toFixed(1)} kB`);
console.log(`sha256: ${createHash("sha256").update(bytes).digest("hex")}`);
