// Turns a store folder (store.json and catalogue.csv) into a site description.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { ITEMS, PRICE_CAPS } from "../../shared/core/method.js";
import { ROOT } from "./site-build.mjs";

/** Read item,price_xof,stock rows. Every mistake is reported with its line number. */
export function parseCatalogue(csv) {
  const [head, ...rows] = csv.trim().split(/\r?\n/);
  if (head.replace(/\s/g, "") !== "item,price_xof,stock") throw new Error('The first line of catalogue.csv must be "item,price_xof,stock".');
  const seen = new Set();
  return rows.filter((row) => row.trim()).map((row, index) => {
    const where = `catalogue.csv line ${index + 2}`;
    const [item, price, stock, ...extra] = row.split(",").map((cell) => cell.trim());
    if (extra.length) throw new Error(`${where}: write amounts without a thousands separator.`);
    if (!Object.hasOwn(ITEMS, item)) throw new Error(`${where}: unknown item "${item}". Use one of: ${Object.keys(ITEMS).join(", ")}.`);
    if (seen.has(item)) throw new Error(`${where}: "${item}" is listed twice.`);
    seen.add(item);
    if (!/^\d+$/.test(price) || Number(price) < 1) throw new Error(`${where}: the price must be a whole number of CFA francs.`);
    if (!/^\d+(?:\.\d+)?$/.test(stock)) throw new Error(`${where}: the stock must be a number.`);
    const cap = PRICE_CAPS.perBag[item];
    if (cap && Number(price) > cap) throw new Error(`${where}: ${price} is above the official ceiling price of ${cap} for ${ITEMS[item].en}.`);
    return { item, priceXof: Number(price), stock: Number(stock) };
  });
}

export function checkProfile(profile) {
  if (!/^[a-z0-9-]{3,40}$/.test(profile.id || "")) throw new Error('store.json: "id" must be 3 to 40 small letters, digits or dashes.');
  if (!/^[a-z0-9_]{3,40}$/.test(profile.network || "")) throw new Error('store.json: "network" must be 3 to 40 small letters, digits or underscores.');
  for (const field of ["name", "city", "pricesDate", "notice", "hours", "delivery", "payment", "primary"]) if (!profile[field]) throw new Error(`store.json: "${field}" is missing.`);
  if (!Array.isArray(profile.payment.numbers)) throw new Error('store.json: "payment.numbers" must be a list. Use [] when you only take payment at the counter.');
  if (/["{}\\]/.test(`${profile.name}${profile.city}${profile.notice.en}`)) throw new Error("store.json: name, city and notice cannot contain quotes, braces or backslashes.");
  return profile;
}

export async function storeSite(folder, { callers = [], overrides = true } = {}) {
  const profile = checkProfile(JSON.parse(await readFile(path.join(folder, "store.json"), "utf8")));
  const catalogue = parseCatalogue(await readFile(path.join(folder, "catalogue.csv"), "utf8"));
  return {
    id: profile.id, brand: profile.name, network: profile.network, frontMan: "counter",
    description: `Ask for prices and stock at ${profile.name}, ${profile.city}.`,
    tags: ["agentified-website", "building-materials", "store"], primary: profile.primary,
    agentTools: ["get_catalogue", "quote_materials", "reserve_materials"], peers: [], networks: {}, callers,
    sources: [path.join(ROOT, "store-kit/site"), ...(overrides ? [path.join(folder, "overrides")] : [])],
    fill: { name: profile.name, network: profile.network, city: profile.city, notice: profile.notice.en, primary: profile.primary },
    publicFiles: ["store.json"],
    files: {
      "store.json": `${JSON.stringify(profile, null, 2)}\n`,
      "js/data.js": `// Written by the store kit from store.json and catalogue.csv.\nexport const PROFILE = ${JSON.stringify(profile, null, 2)};\nexport const CATALOGUE = ${JSON.stringify(catalogue, null, 2)};\n`,
    },
  };
}
