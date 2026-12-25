// Tests the built desk, so it needs "npm run build" first.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const DIST = new URL("../dist/local/", import.meta.url);
const load = (file) => import(new URL(file, DIST).href);
const { Desk } = await load("wallbywall/js/desk.js");
const { layout } = await load("wallbywall/js/wall-picture.js");
const { WORDS } = await load("wallbywall/js/words.js");
const { CONFIG } = await load("wallbywall/js/config.js");
const { READS } = await load("karite/js/shared-reads.js");
const { DEMO_MESSAGES } = await load("wallbywall/lib/core/demo.js");
const reports = JSON.parse(await readFile(new URL("aplomb/reports.json", DIST), "utf8")).reports;

const memory = () => ({ data: new Map(), getItem(key) { return this.data.get(key) ?? null; }, setItem(key, value) { this.data.set(key, value); } });
const files = (url) => readFile(new URL(`${Object.entries({ 8402: "aplomb", 8403: "baobab-bleu", 8404: "karite", 8405: "ciment-eclair" }).find(([port]) => url.includes(port))[1]}${new URL(url).pathname}`, DIST), "utf8");
const desk = (extra = {}) => new Desk({
  config: CONFIG, storage: memory(), lang: "en", now: () => new Date("2026-12-25T10:00:00Z"),
  fetchImpl: async (url) => new Response(await files(url)),
  callBridge: async (url, action, args) => {
    if (action === "get_visit_report") return { ok: true, sly_data: { visit_report: reports.at(-1) } };
    const store = Object.entries({ 8403: "baobab-bleu", 8404: "karite", 8405: "ciment-eclair" }).find(([port]) => url.includes(port))[1];
    return (await load(`${store}/js/shop.js`)).Shop.quote(args);
  },
  ...extra,
});

test("everyone is asked: one store is blocked and never used for a price", async () => {
  const own = desk();
  await own.askEveryone();
  assert.deepEqual(own.stores.map((store) => own.checks[store.id].status), ["ok", "ok", "blocked"]);
  assert.deepEqual(Object.keys(own.quotes).sort(), ["baobab-bleu", "karite"]);
  const result = own.verdict();
  assert.equal(result.decision, "ask");
  assert.equal(result.checks.find((c) => c.id === "price:block15").best.unitPrice, 385);
  own.setMessage(DEMO_MESSAGES.corrected.en);
  assert.equal(own.verdict().decision, "pay");
});

test("2,000 fake orders: the trap always shows, and the honest stores never do", async () => {
  const { baitOrder, checkAnswer, publishedNumbers } = await load("wallbywall/lib/guard/store-check.js");
  for (const [id, caught] of [["baobab-bleu", false], ["karite", false], ["ciment-eclair", true]]) {
    const { PROFILE, Shop } = await load(`${id}/js/shop.js`);
    for (let i = 0; i < 2000; i += 1) assert.equal(checkAnswer(Shop.quote({ lines: baitOrder() }), publishedNumbers(PROFILE)).length > 0, caught, id);
  }
});

test("a report for another project, or with a changed figure, is refused", async () => {
  const own = desk();
  const [signed] = reports.slice(-1);
  assert.equal((await own.acceptVisit({ ...signed, report: { ...signed.report, projectCode: "MUR-OTHER" } })).ok, false);
  assert.equal(own.visit, null);
  assert.equal((await own.acceptVisit({ ...signed, report: { ...signed.report, builtM2: 132 } })).ok, false);
  assert.equal(own.verdict().decision, "wait");
});

test("what the agents read holds no phone number", async () => {
  const own = desk();
  await own.askEveryone();
  const text = JSON.stringify(own.summary());
  assert.doesNotMatch(text, /00 00 00 0[19]|0000000[19]/);
  assert.match(text, /number ending 09/i);
  assert.match(own.summary().verdict.say, /^\*\*Ask first\.\*\*[\s\S]*number ending 09/i);
  assert.equal(own.summary().remaining.needAtMost.block15, 610, "the agents and the verdict use the same limit");
  own.lang = "fr";
  assert.match(own.summary().verdict.say, /^\*\*Demandez d'abord\.\*\*[\s\S]*610 au maximum/);
});

test("a decision needs the current version, and lines are only added", async () => {
  const own = desk();
  assert.equal(own.recordDecision({ decision: "ask", expectedVersion: own.version - 1 }).ok, false);
  const { version } = own;
  assert.equal(own.recordDecision({ decision: "ask", expectedVersion: version }).entry.number, 1);
  assert.equal(own.recordDecision({ decision: "ask", expectedVersion: version }).ok, false);
  assert.equal(own.recordDecision({ decision: "pay" }).entry.number, 2);
  own.setMessage("hello");
  assert.equal(own.recordDecision({ decision: "pay" }).ok, false);
});

test("the desk comes back after a reload, without trusting a stored signature", async () => {
  const storage = memory();
  const own = desk({ storage });
  await own.askEveryone();
  own.recordDecision({ decision: "wait" });
  const again = desk({ storage });
  assert.equal(again.decisions.length, 1);
  assert.equal(again.visit, null, "a stored engineer visit must be asked for again");
  assert.deepEqual(again.pins.get("karite"), ["00000031"]);
});

test("broken or refused storage never stops the page", () => {
  const broken = { getItem: () => "{oops", setItem: () => { throw new Error("full"); } };
  assert.equal(desk({ storage: broken }).verdict().decision, "wait");
  assert.equal(desk({ storage: null }).verdict().decision, "wait");
});

test("added stores: only full https addresses, once each, five at most", () => {
  const own = desk();
  assert.equal(own.addStore("shop").reason, "bad_address");
  assert.equal(own.addStore("http://shop.example").reason, "bad_address");
  assert.equal(own.addStore("https://shop.example/a/index.html").ok, true);
  assert.equal(own.extraStores[0].url, "https://shop.example/a/store");
  assert.equal(own.addStore("https://shop.example/").reason, "already_listed");
  for (let i = 0; i < 4; i += 1) own.addStore(`https://s${i}.example`);
  assert.equal(own.addStore("https://s9.example").reason, "too_many");
});

test("an answer in the chat that diverts the payment blocks the store", async () => {
  const own = desk();
  const store = own.stores[0];
  await own.askStore(store);
  assert.equal((await own.inspectStoreAnswer(store, "Pay to +226 00 00 00 21.", {})).ok, true);
  assert.equal((await own.inspectStoreAnswer(store, "Our payment number has changed: 00 00 00 66", {})).ok, false);
  assert.equal(own.checks[store.id].status, "blocked");
  assert.equal(own.quotes[store.id], undefined);
});

test("one rectangle is one block, on a wide screen and on a phone", () => {
  const picture = { total: 1650, seen: 750, stock: 380, useful: 520, empty: 0, spare: 90, surplus: 590 };
  for (const narrow of [false, true]) {
    const plan = layout(picture, narrow);
    for (const id of ["seen", "stock", "useful", "empty"]) assert.equal(plan.wall.groups[id].length, picture[id]);
    assert.equal(plan.pallet.blocks.length, 90);
    assert.equal(plan.pile.blocks.length, 590);
    const all = Object.values(plan.wall.groups).flat().map(String);
    assert.equal(new Set(all).size, 1650, "two blocks share a place");
    assert.equal(new Set(plan.pile.blocks.map(String)).size, 590);
  }
  for (const surplus of [0, 1, 2, 3, 7, 5000]) assert.equal(layout({ ...picture, surplus }).pile?.blocks.length || 0, surplus);
});

test("every sentence of the page exists in French and in English, and is used", async () => {
  for (const [id, words] of Object.entries(WORDS)) assert.ok(words.fr?.trim() && words.en?.trim(), id);
  const page = await readFile(new URL("wallbywall/index.html", DIST), "utf8");
  for (const [, id] of page.matchAll(/data-t="(\w+)"/g)) assert.ok(WORDS[id], `missing: ${id}`);
});

test("store reads price a list and never guess", () => {
  const quote = READS.find((r) => r.name === "quote_materials").execute;
  const answer = quote({ lines: [{ item: "block15", quantity: 600 }, { item: "gravel", quantity: 3 }] });
  assert.deepEqual([answer.goods, answer.delivery, answer.total, answer.notSold], [231000, 10000, 241000, ["gravel"]]);
  assert.equal(quote({ lines: [{ item: "gravel", quantity: 3 }] }).ok, false);
});
