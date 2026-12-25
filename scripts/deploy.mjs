// Publishes the five sites on Cloudflare Pages, one project each, so each has its own
// address. The sites name each other, so the addresses must be known before the build:
// this creates the projects, reads their addresses, builds, then uploads.
//
//   npx wrangler login        once, in your browser
//   npm run deploy
//
// In place of the login, CLOUDFLARE_API_TOKEN works too (permission: Cloudflare Pages, Edit).
import { spawn, spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./lib/site-build.mjs";

const PROJECTS = {
  wallbywall: "wallbywall",
  aplomb: "wallbywall-aplomb",
  "baobab-bleu": "wallbywall-baobab",
  karite: "wallbywall-karite",
  "ciment-eclair": "wallbywall-eclair",
};
const CONFIG = path.join(ROOT, "config/origins.json");

// GitHub passes a missing secret as an empty text, and wrangler refuses an empty account.
if (!process.env.CLOUDFLARE_ACCOUNT_ID) delete process.env.CLOUDFLARE_ACCOUNT_ID;

/** Run wrangler. --force keeps the pages.dev addresses: some shells are moved to Workers otherwise. */
const wrangler = (args, { show = false, force = false } = {}) => new Promise((resolve) => {
  const child = spawn("npx", ["--yes", "wrangler@4", ...args, ...(force ? ["--force"] : [])], { cwd: ROOT, env: { ...process.env, WRANGLER_HIDE_BANNER: "true" }, stdio: ["inherit", show ? "inherit" : "pipe", "pipe"] });
  let out = "";
  let problems = "";
  child.stdout?.on("data", (data) => { out += data; });
  child.stderr.on("data", (data) => { problems += data; });
  child.on("close", (code) => resolve({ code, out, problems }));
});

function stop(message, result) {
  console.error(message);
  if (result) console.error(`${result.out}\n${result.problems}`.trim().split("\n").slice(-12).join("\n"));
  process.exit(1);
}

/** The projects of this account: name to address. */
async function addresses() {
  const result = await wrangler(["pages", "project", "list", "--json"]);
  if (result.code !== 0) stop("Could not read your Cloudflare projects. Run \"npx wrangler login\" first.", result);
  const list = JSON.parse(result.out.slice(result.out.indexOf("[")));
  return new Map(list.map((project) => [project["Project Name"], project["Project Domains"].split(",").map((s) => s.trim()).find((host) => host.endsWith(".pages.dev"))]));
}

let known = await addresses();
const missing = Object.values(PROJECTS).filter((name) => !known.has(name));
for (const name of missing) {
  const made = await wrangler(["pages", "project", "create", name, "--production-branch", "main"], { force: true });
  if (made.code !== 0) stop(`Could not create the project ${name}.`, made);
  console.log(`Created ${name}.`);
}
if (missing.length) known = await addresses();

const config = JSON.parse(await readFile(CONFIG, "utf8"));
const production = Object.fromEntries(Object.entries(PROJECTS).map(([id, name]) => {
  const host = known.get(name);
  if (!host) stop(`Cloudflare gives no address for ${name}.`);
  return [id, `https://${host}`];
}));
if (JSON.stringify(production) !== JSON.stringify(config.production)) {
  await writeFile(CONFIG, `${JSON.stringify({ ...config, production }, null, 2)}\n`);
  console.log("Cloudflare gave other addresses than config/origins.json. The file is updated: commit it.");
}

const build = spawnSync(process.execPath, [path.join(ROOT, "scripts/build.mjs"), "production"], { stdio: "inherit" });
if (build.status !== 0) process.exit(1);

for (const [id, name] of Object.entries(PROJECTS)) {
  const sent = await wrangler(["pages", "deploy", path.join(ROOT, "dist/production", id), "--project-name", name, "--branch", "main", "--commit-dirty=true"], { force: true });
  if (sent.code !== 0) stop(`Could not publish ${name}.`, sent);
  console.log(`Published ${production[id]}`);
}
console.log("\nNow run the official check on the live sites: npm run conformance production");
