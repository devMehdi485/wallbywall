// Downloads the official browser runtime and the conformance check into vendor/, at one
// pinned commit, and refuses any file whose SHA-256 differs from config/upstream.lock.json.
// The runtime is used unchanged (Apache-2.0), so it is not copied into this repository.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const digest = (data) => createHash("sha256").update(data).digest("hex");

async function download(url, attempts = 4) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      if (attempt === attempts) throw new Error(`Could not download ${url}: ${error.message}`);
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
    }
  }
}

export async function fetchUpstream() {
  const lock = JSON.parse(await readFile(path.join(ROOT, "config/upstream.lock.json"), "utf8"));
  const queue = Object.entries(lock.files);
  let downloaded = 0;
  const worker = async () => {
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [name, expected] = next;
      const target = path.join(ROOT, "vendor", name);
      const present = await readFile(target).catch(() => null);
      if (present && digest(present) === expected) continue;
      const data = await download(`https://raw.githubusercontent.com/${lock.repository}/${lock.commit}/${name}`);
      if (digest(data) !== expected) throw new Error(`${name} does not match its locked SHA-256. Nothing was written.`);
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, data);
      downloaded += 1;
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return { downloaded, total: Object.keys(lock.files).length, commit: lock.commit };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { downloaded, total, commit } = await fetchUpstream();
  console.log(`Upstream ${commit.slice(0, 8)}: ${total} files verified, ${downloaded} downloaded.`);
}
