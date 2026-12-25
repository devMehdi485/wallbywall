// Writes config/upstream.lock.json: the exact files this project takes from the official
// challenge repository, with their SHA-256. Run it only to move to a newer commit.
//
// Usage: node scripts/lock-upstream.mjs <clone of cognizant-ai-labs/agentic-web> <commit>
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const [clone, commit] = process.argv.slice(2);
if (!clone || !/^[0-9a-f]{40}$/.test(commit || "")) {
  console.error("Usage: node scripts/lock-upstream.mjs <clone> <40-character commit>");
  process.exit(1);
}

const FOLDERS = ["skills/agentify-website/runtime", "skills/agentify-website/scripts", "conformance"];
const FILES = ["skills/agentify-website/templates/bridge/action-bridge.html", "skills/agentify-website/templates/network.hocon"];
const SKIP = /\/tests?\/|\.test\.mjs$|\.md$(?<!runtime\/README\.md)/;

async function walk(folder) {
  const entries = await readdir(path.join(clone, folder), { withFileTypes: true });
  const nested = await Promise.all(entries.map((e) => (e.isDirectory() ? walk(`${folder}/${e.name}`) : [`${folder}/${e.name}`])));
  return nested.flat();
}

const names = [...(await Promise.all(FOLDERS.map(walk))).flat(), ...FILES].filter((name) => !SKIP.test(name)).sort();
const files = {};
for (const name of names) files[name] = createHash("sha256").update(await readFile(path.join(clone, name))).digest("hex");
const target = new URL("../config/upstream.lock.json", import.meta.url);
await writeFile(target, `${JSON.stringify({ repository: "cognizant-ai-labs/agentic-web", commit, files }, null, 2)}\n`);
console.log(`${names.length} files locked at ${commit.slice(0, 8)}.`);
