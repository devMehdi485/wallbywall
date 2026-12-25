// Publishes the five sites on Cloudflare Pages, one project each, so each has its own
// origin. The project name is the first part of its address in config/origins.json.
//
//   npx wrangler login        once, in your browser
//   npm run deploy
//
// Any static host works too: publish each folder of dist/production on its own address.
import { spawn, spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./lib/site-build.mjs";

const origins = JSON.parse(await readFile(path.join(ROOT, "config/origins.json"), "utf8")).production;
const build = spawnSync(process.execPath, [path.join(ROOT, "scripts/build.mjs"), "production"], { stdio: "inherit" });
if (build.status !== 0) process.exit(1);

const wrangler = (args, stdio) => new Promise((resolve) => {
  const child = spawn("npx", ["--yes", "wrangler@4", ...args], { cwd: ROOT, stdio });
  let text = "";
  child.stdout?.on("data", (data) => { text += data; });
  child.stderr?.on("data", (data) => { text += data; });
  child.on("close", (code) => resolve({ code, text }));
});

let failed = false;
for (const [id, origin] of Object.entries(origins)) {
  const { host } = new URL(origin);
  if (!host.endsWith(".pages.dev")) {
    console.log(`${id}: ${host} is not a pages.dev address. Publish dist/production/${id} there yourself.`);
    continue;
  }
  const project = host.replace(".pages.dev", "");
  const created = await wrangler(["pages", "project", "create", project, "--production-branch", "main"], "pipe");
  // Cloudflare adds letters to the address when the name is taken by someone else.
  const given = created.text.match(/https:\/\/([\w-]+\.pages\.dev)/)?.[1];
  if (created.code === 0 && given && given !== host) {
    console.error(`${id}: Cloudflare gave ${given} because ${host} is taken. Put https://${given} in config/origins.json, then run this again.`);
    failed = true;
    continue;
  }
  if (created.code !== 0 && !/already exists/i.test(created.text)) {
    console.error(`${id}: could not create the project.\n${created.text.trim().split("\n").slice(-6).join("\n")}`);
    process.exit(1);
  }
  const sent = await wrangler(["pages", "deploy", path.join(ROOT, "dist/production", id), "--project-name", project, "--branch", "main", "--commit-dirty=true"], "inherit");
  if (sent.code !== 0) failed = true;
}
if (failed) process.exit(1);
console.log("\nPublished. Now run: node scripts/conformance.mjs production");
