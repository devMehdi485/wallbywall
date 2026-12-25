import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { checkProfile, parseCatalogue } from "../scripts/lib/store.mjs";
import { parseHeaders } from "../scripts/lib/static-server.mjs";

const HEAD = "item,price_xof,stock\n";
const EXAMPLE = new URL("../store-kit/examples/karite/", import.meta.url);

test("a price list is read, and every mistake names its line", () => {
  assert.deepEqual(parseCatalogue(`${HEAD}block15,400,1200\r\nsand,9000,12.5\n`), [{ item: "block15", priceXof: 400, stock: 1200 }, { item: "sand", priceXof: 9000, stock: 12.5 }]);
  const wrong = [
    ["block15,1,200,50", /line 2: write amounts without a thousands separator/], ["tiles,400,1", /line 2: unknown item "tiles"/],
    ["block15,400,1\nblock15,380,1", /line 3: "block15" is listed twice/], ["block15,free,1", /line 2: the price/], ["block15,400,many", /line 2: the stock/],
    ["cement45,6000,1", /above the official ceiling price of 5750/],
  ];
  for (const [row, message] of wrong) assert.throws(() => parseCatalogue(HEAD + row), message);
  assert.throws(() => parseCatalogue("block15,400,1"), /first line/);
});

test("a store profile without a field is refused", async () => {
  const profile = JSON.parse(await readFile(new URL("store.json", EXAMPLE), "utf8"));
  assert.equal(checkProfile(profile), profile);
  assert.throws(() => checkProfile({ ...profile, payment: undefined }), /"payment" is missing/);
  assert.throws(() => checkProfile({ ...profile, id: "My Store" }), /"id" must be/);
  assert.throws(() => checkProfile({ ...profile, name: 'A "store"' }), /cannot contain quotes/);
});

test("a new store builds from two files and shares only its reads", async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), "store-"));
  try {
    const profile = JSON.parse(await readFile(new URL("store.json", EXAMPLE), "utf8"));
    await writeFile(path.join(folder, "store.json"), JSON.stringify({ ...profile, id: "chez-test", network: "chez_test", name: "Chez Test" }));
    await writeFile(path.join(folder, "catalogue.csv"), `${HEAD}block15,390,900\n`);
    const out = path.join(folder, "site");
    const run = spawnSync(process.execPath, ["scripts/build-store.mjs", folder, "--out", out], { encoding: "utf8" });
    assert.equal(run.status, 0, run.stderr);
    const manifest = JSON.parse(await readFile(path.join(out, "agent-manifest.json"), "utf8"));
    assert.equal(manifest.networks[0].name, "chez_test");
    assert.match(await readFile(path.join(out, "js/data.js"), "utf8"), /"priceXof": 390/);
    assert.match(await readFile(path.join(out, "bridge/bridge-actions.js"), "utf8"), /const CALLERS = \[\];/);
    const network = await readFile(path.join(out, "chez_test.network.json"), "utf8");
    assert.ok(network.includes("Chez Test") && !network.includes("{{"));
    const open = parseHeaders(await readFile(path.join(out, "_headers"), "utf8")).filter((r) => r.headers["Access-Control-Allow-Origin"]).map((r) => r.path);
    assert.ok(open.includes("/store.json") && open.includes("/chez_test.network.json"));
    assert.ok(!open.includes("/*"));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});
