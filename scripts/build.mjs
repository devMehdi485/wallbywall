// Builds the five demonstration sites into dist/<target>/<site>/.
//
//   node scripts/build.mjs              for this computer (http://127.0.0.1:840x)
//   node scripts/build.mjs production   for the addresses in config/origins.json
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { METHOD, PRICE_CAPS } from "../shared/core/method.js";
import { fetchUpstream } from "./fetch-upstream.mjs";
import { buildSite, ROOT } from "./lib/site-build.mjs";
import { storeSite } from "./lib/store.mjs";

const target = process.argv[2] || "local";
const origins = JSON.parse(await readFile(path.join(ROOT, "config/origins.json"), "utf8"))[target];
if (!origins) {
  console.error(`config/origins.json has no "${target}".`);
  process.exit(1);
}
const json = async (file) => JSON.parse(await readFile(path.join(ROOT, file), "utf8"));
const exists = (file) => access(file).then(() => true, () => false);

await fetchUpstream();
const stores = await Promise.all(["baobab-bleu", "karite", "ciment-eclair"].map(async (id) => {
  const folder = path.join(ROOT, "store-kit/examples", id);
  return storeSite(folder, { callers: [origins.wallbywall], overrides: await exists(path.join(folder, "overrides")) });
}));
const office = { ...(await json("sites/aplomb/site.json")), networks: {}, callers: [origins.wallbywall], sources: [path.join(ROOT, "sites/aplomb")], publicFiles: ["public-key.json", "reports.json"] };
const networks = Object.fromEntries([office, ...stores].map((site) => [site.id, site.network]));
const urlOf = (site) => `${origins[site.id]}/${site.network}`;
const desk = {
  ...(await json("sites/wallbywall/site.json")), networks, sources: [path.join(ROOT, "sites/wallbywall")], publicFiles: ["method.json"],
  files: { "method.json": `${JSON.stringify({ ...METHOD, priceCaps: PRICE_CAPS }, null, 2)}\n` },
  config: {
    origin: origins.wallbywall,
    engineer: { name: "Cabinet Aplomb (demo)", url: urlOf(office), publicKey: await json("sites/aplomb/public-key.json") },
    stores: stores.map((site) => ({ id: site.id, name: site.brand, url: urlOf(site) })),
  },
};

const started = Date.now();
const results = await Promise.all([desk, office, ...stores].map((site) => buildSite(site, origins, path.join(ROOT, "dist", target, site.id))));
for (const { id, warnings } of results) console.log(`  ${id}${warnings.length ? `\n    ${warnings.join("\n    ")}` : ""}`);
console.log(`Built ${results.length} sites for "${target}" in ${Date.now() - started} ms.`);
