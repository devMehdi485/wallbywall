// Runs the official conformance check of the challenge on every site, a few at a time.
//
//   node scripts/conformance.mjs              the local sites (run "npm run serve" first)
//   node scripts/conformance.mjs production   the public addresses in config/origins.json
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ROOT } from "./lib/site-build.mjs";

const target = process.argv[2] || "local";
const origins = JSON.parse(await readFile(path.join(ROOT, "config/origins.json"), "utf8"))[target];
const script = path.join(ROOT, "vendor/conformance/check_site.mjs");
const options = ["--json", ...(process.env.CONFORMANCE_OTARI_API_KEY ? [] : ["--scripted-only"]), ...(target === "local" ? ["--local-site"] : [])];

function check([id, origin]) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, `${origin}/`, ...options], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (data) => { out += data; });
    child.stderr.on("data", (data) => { err += data; });
    child.on("close", (code) => {
      let report = null;
      try { report = JSON.parse(out); } catch { /* The text is printed below. */ }
      resolve({ id, code, report, text: `${out}${err}` });
    });
  });
}

const queue = Object.entries(origins);
const results = [];
const worker = async () => { for (let next = queue.shift(); next; next = queue.shift()) results.push(await check(next)); };
await Promise.all([worker(), worker(), worker()]);

let failed = 0;
for (const { id, code, report, text } of results.sort((a, b) => a.id.localeCompare(b.id))) {
  if (code !== 0) failed += 1;
  const site = report?.sites?.[0] || report;
  const checks = site?.checks || site?.results || [];
  const count = (status) => checks.filter((c) => c.status.toUpperCase() === status).length;
  console.log(`\n${id}: ${code === 0 ? "PASS" : `exit code ${code}`}${checks.length ? ` (${count("PASS")} pass, ${count("WARN")} warn, ${count("FAIL")} fail)` : ""}`);
  if (!checks.length) console.log(text.slice(-3000));
  for (const c of checks.filter((entry) => !["PASS", "INFO"].includes(entry.status.toUpperCase()))) console.log(`  ${c.status} ${c.id}: ${(c.findings || []).map((f) => f.message).join(" ").slice(0, 400)}`);
}
process.exit(failed ? 1 : 0);
