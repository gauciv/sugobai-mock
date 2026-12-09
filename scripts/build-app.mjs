// Builds the Android app's web assets into www/ (Capacitor's webDir).
// The web demo is the repo root as-is; this build is the same app on Firestore: js/sample.js and js/demo.js
// are left out, and the Firestore backend (src/live.js) is bundled in their place. Sample people live in
// Firestore (scripts/seed.mjs), so their photos ship with the app.
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = join(root, "www");

// Only what the app needs. The QR code is demo-only; the sample photos are used by the seeded sample accounts.
const COPY = [
  "styles",
  "assets/people",
  "assets/work",
  "assets/fonts",
  "assets/sugobai-mark-96.webp",
  "assets/sugobai-mark-256.webp",
  "js/icons.js",
  "js/core.js",
  "js/components.js",
  "js/screens.js",
  "js/jobs.js",
  "js/onboard.js",
  "js/simulate.js",
  "js/app.js",
];

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "js"), { recursive: true });
for (const path of COPY) await cp(join(root, path), join(out, path), { recursive: true });

await build({
  entryPoints: [join(root, "src/live.js")],
  outfile: join(out, "js/live.js"),
  bundle: true,
  format: "iife",
  target: ["chrome100"],
  minify: true,
  legalComments: "none",
  logLevel: "warning",
});

// index.html: drop everything between demo markers, load the bundled backend in place of the demo.
let html = await readFile(join(root, "index.html"), "utf8");
html = html.replace(/[ \t]*<!-- demo:start -->[\s\S]*?<!-- demo:end -->\n?/g, "");
html = html.replace("<!-- app:script -->", '<script src="js/live.js"></script>');
if (html.includes("demo.js") || !html.includes("js/live.js")) throw new Error("index.html markers missing: demo data would ship in the app");
await writeFile(join(out, "index.html"), html);

async function size(dir) {
  let total = 0;
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    const s = await stat(p);
    total += s.isDirectory() ? await size(p) : s.size;
  }
  return total;
}
console.log(`www/ built: ${(await size(out) / 1024).toFixed(0)} KB, on Firestore`);
