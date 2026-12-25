// Turns a price list into an agent site, ready to publish.
//
//   node scripts/build-store.mjs <folder> [--out <folder>] [--caller <origin>]...
//
// <folder> holds store.json and catalogue.csv. A --caller site may also open the
// reservation window. Without one, other sites can only read prices.
import path from "node:path";
import { fetchUpstream } from "./fetch-upstream.mjs";
import { buildSite } from "./lib/site-build.mjs";
import { storeSite } from "./lib/store.mjs";

const args = process.argv.slice(2);
const callers = [];
let folder = "";
let out = "";
while (args.length) {
  const arg = args.shift();
  if (arg === "--out") out = args.shift() || "";
  else if (arg === "--caller") callers.push(args.shift() || "");
  else folder = arg;
}
try {
  if (!folder) throw new Error("Usage: node scripts/build-store.mjs <folder> [--out <folder>] [--caller <origin>]...");
  for (const caller of callers) if (!URL.canParse(caller) || new URL(caller).origin !== caller) throw new Error(`--caller needs an exact origin such as https://wallbywall.pages.dev, not "${caller}".`);
  const site = await storeSite(path.resolve(folder), { callers, overrides: false });
  const target = path.resolve(out || path.join("dist/stores", site.id));
  await fetchUpstream();
  await buildSite(site, {}, target);
  console.log(`${site.brand} is ready in ${path.relative(process.cwd(), target) || "."}. Publish that folder on any static host with https.`);
} catch (error) {
  console.error(error.code === "ENOENT" ? `File not found: ${error.path}` : error.message);
  process.exit(1);
}
