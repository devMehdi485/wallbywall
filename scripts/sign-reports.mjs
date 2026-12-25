// Signs the engineer's visit reports.
//
//   node scripts/sign-reports.mjs            sign sites/aplomb/reports.source.json
//   node scripts/sign-reports.mjs --new-key  first make a new key pair
//
// The private key stays in keys/, which git ignores. Without it, the reports already
// signed keep working and can still be verified, but nobody can write new ones.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { signReport, verifyReport } from "../shared/core/signature.js";

const PRIVATE = new URL("../keys/aplomb.private.json", import.meta.url);
const PUBLIC = new URL("../sites/aplomb/public-key.json", import.meta.url);
const SOURCE = new URL("../sites/aplomb/reports.source.json", import.meta.url);
const TARGET = new URL("../sites/aplomb/reports.json", import.meta.url);

if (process.argv.includes("--new-key")) {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const [secret, open] = await Promise.all([crypto.subtle.exportKey("jwk", pair.privateKey), crypto.subtle.exportKey("jwk", pair.publicKey)]);
  await mkdir(new URL("../keys/", import.meta.url), { recursive: true });
  await writeFile(PRIVATE, JSON.stringify(secret), { mode: 0o600 });
  await writeFile(PUBLIC, `${JSON.stringify({ kty: open.kty, crv: open.crv, x: open.x, y: open.y }, null, 2)}\n`);
}

const secret = JSON.parse(await readFile(PRIVATE, "utf8").catch(() => {
  console.error("No private key in keys/. Run with --new-key to make one.");
  process.exit(1);
}));
const open = JSON.parse(await readFile(PUBLIC, "utf8"));
const reports = [];
for (const report of JSON.parse(await readFile(SOURCE, "utf8"))) {
  const signature = await signReport(report, secret);
  if (!(await verifyReport(report, signature, open))) throw new Error("The private key does not match public-key.json.");
  reports.push({ report, signature });
}
await writeFile(TARGET, `${JSON.stringify({ algorithm: "ECDSA P-256 SHA-256 over the report as JSON with sorted keys", reports }, null, 2)}\n`);
console.log(`${reports.length} reports signed.`);
