// Builds the web demo into dist/ for Firebase Hosting (https://sugobai-app.web.app).
// The demo runs straight from the repo root with no build step; this only copies the files it
// serves, so the Android project, the Firebase backend source and node_modules stay off the web.
import { cp, mkdir, readFile, rm, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "dist");

const COPY = [
  "index.html",
  "styles",
  "assets/fonts",
  "assets/people",
  "assets/work",
  "assets/sugobai-mark-96.webp",
  "assets/sugobai-mark-256.webp",
  "assets/qr-sugobai.svg",
  "js/icons.js",
  "js/core.js",
  "js/sample.js",
  "js/demo.js",
  "js/components.js",
  "js/screens.js",
  "js/jobs.js",
  "js/onboard.js",
  "js/simulate.js",
  "js/app.js",
];

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const path of COPY) await cp(join(root, path), join(out, path), { recursive: true });

// Every local file index.html points at must have been copied.
const html = await readFile(join(out, "index.html"), "utf8");
for (const [, path] of html.matchAll(/(?:href|src)="([^"#:]+)"/g)) {
  await stat(join(out, path)).catch(() => { throw new Error(`index.html needs ${path}, which isn't in dist/`); });
}

async function size(dir) {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    total += entry.isDirectory() ? await size(path) : (await stat(path)).size;
  }
  return total;
}
console.log(`dist/ built: ${Math.round((await size(out)) / 1024)} KB`);
