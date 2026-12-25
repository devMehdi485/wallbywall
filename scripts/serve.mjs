// Serves the five local sites, each on its own origin. Stop it with Ctrl+C.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./lib/site-build.mjs";
import { serveFolder } from "./lib/static-server.mjs";

const origins = JSON.parse(await readFile(path.join(ROOT, "config/origins.json"), "utf8")).local;
for (const [id, origin] of Object.entries(origins)) {
  await serveFolder(path.join(ROOT, "dist/local", id), Number(new URL(origin).port));
  console.log(`${id.padEnd(14)} ${origin}/`);
}
